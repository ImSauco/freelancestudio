import {useLayoutEffect,useRef,type ReactNode} from "react";
import {X} from "lucide-react";

export function PageTitle({kicker,title,children}:{kicker:string;title:string;children?:ReactNode}){
 return <div className="page-title"><div><span>{kicker}</span><h1 tabIndex={-1}>{title}</h1></div>{children}</div>
}

export function Dialog({title,close,children,className}:{title:string;close:()=>void;children:ReactNode;className:string}){
 const ref=useRef<HTMLDialogElement>(null);
 useLayoutEffect(()=>{
  const dialog=ref.current!;
  const previous=document.body.style.overflow;
  dialog.showModal();
  document.body.style.overflow="hidden";
  const first=dialog.querySelector<HTMLElement>(".modal-form input:not([type=hidden]):not([disabled]),.modal-form select");
  if(first&&!matchMedia("(pointer: coarse)").matches)first.focus({preventScroll:true});
  return ()=>{
   dialog.close();
   document.body.style.overflow=previous;
   requestAnimationFrame(()=>{
    if(document.activeElement===document.body)document.querySelector<HTMLElement>("main h1")?.focus({preventScroll:true});
   });
  };
 },[]);
 return <dialog ref={ref} aria-label={title} className={className} onCancel={e=>{e.preventDefault();close()}}
  onClick={e=>{if(e.target===e.currentTarget)close()}}>{children}</dialog>;
}

export function Modal({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
 return <Dialog title={title} close={close} className="modal-back">
  <div className="modal">
   <div className="modal-head"><div><span>Freelio</span><h2>{title}</h2></div>
    <button aria-label="Cerrar diálogo" onClick={close}><X/></button>
   </div>
   {children}
  </div>
 </Dialog>
}
