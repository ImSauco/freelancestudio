const { _electron } = require("playwright");
const { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { tmpdir } = require("node:os");
const { execFileSync } = require("node:child_process");
const { generateKeyPairSync } = require("node:crypto");
const assert = require("node:assert/strict");

async function smoke() {
  const root = mkdtempSync(join(tmpdir(), "freelio-desktop-"));
  const profile = join(root, "profile");
  const pem = join(root, "issuer.pem");
  const file = join(root, "test.freelio");
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.VITE_DEV_SERVER_URL;
  delete env.FREELIO_AEAT_PRE;
  try {
    writeFileSync(pem, generateKeyPairSync("ed25519").privateKey.export({format:"pem", type:"pkcs8"}));
    const issuer = (...args) => execFileSync(process.execPath, ["scripts/pro.mjs", pem, ...args]);
    process.env.VITE_PRO_PUBLIC_KEY = issuer().toString().trim().split("=").slice(1).join("=");
    issuer(file, "acct_42");
    process.env.VITE_SUPABASE_URL = "https://freelio-test.supabase.co";
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    process.env.VITE_BILLING_TEST = "true";
    execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", join(root, "dist")]);
    mkdirSync(join(root, "electron"));
    mkdirSync(join(root, "electron","schemas"));
    for (const name of ["SuministroLR.xsd","SuministroInformacion.xsd","xmldsig-core-schema.xsd"])
      copyFileSync(resolve("electron","schemas",name),join(root,"electron","schemas",name));
    mkdirSync(join(root,"node_modules","xmllint-wasm"),{recursive:true});
    for (const name of ["package.json","index-node.js","xmllint-node.js","xmllint.wasm"])
      copyFileSync(resolve("node_modules","xmllint-wasm",name),join(root,"node_modules","xmllint-wasm",name));
    for (const name of ["main.cjs", "preload.cjs", "database.cjs", "certificate.cjs"])
      copyFileSync(resolve("electron", name), join(root, "electron", name));
    for (const step of ["activate", "remove", "check"]) {
      console.log("Starting Electron", step);
      const app = await _electron.launch({
        executablePath: require("electron"),
        args: ["--user-data-dir=" + profile, join(root, "electron/main.cjs")],
        env, timeout: 15000,
      });
      try {
        assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), profile);
        const page = await app.firstWindow();
        page.setDefaultTimeout(6000);
        page.on("pageerror", console.error);
        if (step === "activate") {
          await page.getByText("Crear mi espacio").click();
          await page.getByPlaceholder("Marina Ruiz").fill("Ana");
          await page.getByPlaceholder("Estudio Marina").fill("Estudio Test");
          await page.getByPlaceholder(/Diseño, desarrollo/).fill("Arte");
          await page.getByText("Entrar a mi dashboard").click();
        }
        await page.getByText("Ajustes", {exact:true}).first().click();
        const panel = page.locator("section.plan-summary");
        assert.equal(await panel.locator("h3").innerText(), "Tu plan · " + (step === "remove" ? "Pro" : "Free"));
        const data = await page.evaluate(() => window.freelioStorage.read());
        assert.ok(data.snapshot.includes("Estudio Test"));
        if (step === "activate") {
          const trial = page.locator(".fiscal-trial");
          await trial.locator("summary").click();
          const certificate = trial.getByLabel("Consultar certificado público");
          await certificate.setInputFiles({name:"invalid.cer",mimeType:"application/octet-stream",buffer:Buffer.from("invalid")});
          await trial.getByRole("alert").waitFor();
          await certificate.setInputFiles({name:"test.crt",mimeType:"application/octet-stream",buffer:Buffer.from(require("node:tls").rootCertificates[0])});
          await trial.getByText(/autoridad certificadora/).waitFor();
          await trial.getByText("Simular alta").click();
          await trial.getByText("Simular anulación").click();
          await trial.locator("code").nth(1).waitFor();
          assert.equal(await trial.locator("code").count(),2);
          await page.evaluate(() => {
            const create = URL.createObjectURL.bind(URL);
            URL.createObjectURL = blob => {
              if (blob.type === "application/xml") window.testXml = blob.text();
              return create(blob);
            };
            const click = HTMLAnchorElement.prototype.click;
            HTMLAnchorElement.prototype.click = function () {
              if (this.download !== "freelio-prueba-sin-validez.xml") click.call(this);
            };
          });
          await trial.getByText("Descargar XML de prueba").click();
          await page.waitForFunction(() => !!window.testXml);
          assert.deepEqual(await page.evaluate(async () => {
            const doc = new DOMParser().parseFromString(await window.testXml,"application/xml");
            return ["parsererror","RegistroAlta","RegistroAnulacion","PrimerRegistro","RegistroAnterior"].map(
              name => doc.getElementsByTagNameNS("*",name).length);
          }),[0,1,1,1,1]);
          const replies = ["Correcto","AceptadoConErrores","Incorrecto"].map((state,index) =>
            "<RespuestaLinea><IDFactura><NumSerieFactura>F"+index+"</NumSerieFactura></IDFactura>"+
            "<Operacion><TipoOperacion>Alta</TipoOperacion></Operacion><EstadoRegistro>"+state+"</EstadoRegistro></RespuestaLinea>");
          await trial.getByLabel("Leer respuesta XML").setInputFiles({name:"response.xml",mimeType:"application/xml",
            buffer:Buffer.from("<Respuesta><EstadoEnvio>ParcialmenteCorrecto</EstadoEnvio>"+replies.join("")+"</Respuesta>")});
          await trial.getByText("Alta · F0 · Aceptado",{exact:true}).waitFor();
          await trial.getByText("Alta · F1 · Aceptado con errores").waitFor();
          await trial.getByText("Alta · F2 · Rechazado").waitFor();
          page.once("dialog", dialog => dialog.accept());
          await trial.getByText("Registrar borrador de prueba").click();
          await trial.getByText(/PR-F-.*Alta/).click();
          page.once("dialog", dialog => dialog.accept());
          await trial.getByText("Rectificar importe completo").click();
          await trial.getByText(/PR-R-.*Rectificación/).click();
          await trial.getByText("Procesar cola simulada").click();
          await trial.getByText(/Cola vacía/).waitFor();
          console.log("OK fiscal ledger and simulated queue");
          await trial.locator("summary").first().click();
          console.log("OK certificate and fiscal simulation");
          const input = panel.locator("input");
          await input.setInputFiles({name:"bad.freelio", mimeType:"text/plain", buffer:Buffer.from("invalid")});
          await panel.getByText(/No se pudo verificar/).waitFor();
          await input.setInputFiles(file);
          await panel.getByText(/Licencia guardada/).waitFor();
        } else {
          const local = step === "remove";
          const book = await page.evaluate(()=>window.freelioFiscal.list("89890001K"));
          assert.equal(book.length,2);
          assert.equal(book[1].history[0].status,"accepted");
          if (local) await panel.getByText(/acct_42/).waitFor();
          const requests = [];
          let state = "none";
          let pro = false;
          let remote = null;
          let revision = 0;
          await page.route("https://freelio-test.supabase.co/**", async route => {
            const request = route.request();
            const path = new URL(request.url()).pathname.split("/").pop();
            const body = request.postDataJSON();
            if (path === "sync_workspace") {
              const applied = body.incoming !== null && body.expected === revision;
              if (applied) {
                remote = body.incoming;
                revision++;
              }
              return route.fulfill({status:200,json:{
                revision, applied, changedAt:new Date().toISOString(),
                snapshot:applied || body.expected === revision ? null : remote,
              }});
            }
            if (path === "billing") {
              assert.equal(body.mode, "test");
              if (body.action !== "status") assert.equal(body.action, local ? "checkout" : "pro");
              const json = body.action === "status" ? {state,pro,processing:false} : {url:"https://checkout.stripe.com/c/pay/test"};
              return route.fulfill({status:200,json});
            }
            requests.push({path, body});
            const invalid = body.token === "000000";
            await route.fulfill({
              status: invalid ? 403 : 200,
              json: path === "verify" && !invalid ? {
                user: {id:"acct_42", email:body.email, email_confirmed_at:"2026-01-01"},
                access_token:"temporary", expires_in:3600,
              } : {},
            });
          });
          const account = page.locator(".account-panel");
          await account.getByText("Crear una cuenta").click();
          await account.getByLabel("Correo electrónico").fill("ana@example.test");
          await account.getByText("Crear cuenta con código").click();
          await account.getByLabel(/Código enviado/).fill("000000");
          await account.getByText("Verificar código").click();
          await account.getByText(/No se pudo verificar/).waitFor();
          await account.getByLabel(/Código enviado/).fill("123456");
          await account.getByText("Verificar código").click();
          if (local) await account.getByText(/coincide con esta cuenta/).waitFor();
          await account.getByText(local ? "Suscribirme" : "Comprar Pro").click();
          assert.equal(await account.locator("a").getAttribute("href"), "https://checkout.stripe.com/c/pay/test");
          console.log("OK checkout");
          if (!local) {
            for (const paid of [true,false,true]) {
              pro = paid;
              await account.getByText("Actualizar estado").click();
              await panel.getByText(paid ? "Tu plan · Pro" : "Tu plan · Free", {exact:true}).waitFor();
            }
            console.log("OK Pro purchase and refund");
          }
          for (const next of local ? ["active","pending","ending"] : []) {
            state = next;
            await account.getByText("Actualizar estado").click();
            await panel.getByText(next === "pending" ? "Tu plan · Pro" : "Tu plan · Pro + Suscripción", {exact:true}).waitFor();
          }
          if (local) {
            const cloud = page.locator("section.plan-summary").filter({hasText:"Sincronización entre dispositivos"});
            await cloud.getByText("Activar sincronización").click();
            await cloud.getByText(/Revisión 1/).waitFor();
            assert.equal(JSON.parse(remote).profile.business,"Estudio Test");
            function otherDevice(name) {
              const copy = JSON.parse(remote);
              copy.profile.business = name;
              remote = JSON.stringify(copy);
              revision++;
            }
            otherDevice("Otro dispositivo");
            await cloud.getByText("Sincronizar ahora").click();
            await cloud.getByText(/Revisión 2/).waitFor();
            assert.ok((await page.evaluate(() => window.freelioStorage.read())).snapshot.includes("Otro dispositivo"));
            await page.getByLabel("Jornada habitual (horas)").fill("8");
            otherDevice("Segundo cambio");
            await cloud.getByText("Sincronizar ahora").click();
            await cloud.getByText(/Las copias son distintas/).waitFor();
            assert.equal(revision,3);
            page.once("dialog", dialog => dialog.accept());
            await cloud.getByText("Conservar este dispositivo").click();
            await cloud.getByText(/Revisión 4/).waitFor();
            assert.equal(JSON.parse(remote).preferences.workdayHours,8);
            otherDevice("Estudio Test");
            await cloud.getByText("Detener sincronización").click();
            await cloud.getByText("Activar sincronización").click();
            await cloud.getByText(/Las copias son distintas/).waitFor();
            page.once("dialog", dialog => dialog.accept());
            await cloud.getByText("Usar la copia de la cuenta").click();
            await cloud.getByText(/Revisión 5/).waitFor();
            await page.getByLabel("Jornada habitual (horas)").fill("7");
            await cloud.getByText(/Revisión 6/).waitFor();
            assert.equal(JSON.parse(remote).preferences.workdayHours,7);
            assert.equal(JSON.parse(remote).profile.business,"Estudio Test");
            console.log("OK device sync, conflict and recovery");
          }
          assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes("ana@example.test"));
          await account.getByText("Cerrar sesión").click();
          await account.getByText("Sesión cerrada.").waitFor();
          await panel.getByText(local ? "Tu plan · Pro" : "Tu plan · Free", {exact:true}).waitFor();
          assert.deepEqual(requests.map(r => r.path), ["otp", "verify", "verify", "logout"]);
          assert.equal(requests[0].body.create_user, true);
          console.log("OK account");
          if (local) {
            page.once("dialog", dialog => dialog.accept());
            await panel.getByText(/Quitar licencia/).click();
            await panel.getByText(/Licencia retirada/).waitFor();
          }
        }
        console.log("OK", step);
      } finally {
        await app.close();
      }
    }
  } finally {
    rmSync(root, {recursive:true, force:true, maxRetries:5});
  }
}
smoke().catch(error => { console.error(error); process.exitCode = 1; });
