export interface QueuedOp {id:number;module:string;action:string;payload:Record<string,unknown>;timestamp:number;retryCount:number}
const SK='offline_queue'
export function getQueue():QueuedOp[]{const r=localStorage.getItem(SK);return r?JSON.parse(r):[]}
export function enqueue(op:Omit<QueuedOp,'id'|'timestamp'|'retryCount'>):void{const q=getQueue();q.push({...op,id:Date.now(),timestamp:Date.now(),retryCount:0});localStorage.setItem(SK,JSON.stringify(q))}
export function dequeue(id:number):void{const q=getQueue().filter(o=>o.id!==id);localStorage.setItem(SK,JSON.stringify(q))}
export function clearQueue():void{localStorage.removeItem(SK)}
export function getQueueSize():number{return getQueue().length}
export function isOnline():boolean{return navigator.onLine}
export async function syncQueue(fn:(op:QueuedOp)=>Promise<boolean>):Promise<{success:number;failed:number}>{const q=getQueue();let s=0,f=0;for(const o of q){try{if(await fn(o)){dequeue(o.id);s++}else{o.retryCount++;f++}}catch{o.retryCount++;f++}}if(f===0)clearQueue();else localStorage.setItem(SK,JSON.stringify(q.filter(x=>x.retryCount<3)));return{success:s,failed:f}}