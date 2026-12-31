import type {User} from 'firebase/auth';
import {apiUrl} from './config';

// Some signed-in browsers support AbortController but lack AbortSignal.any.
export async function accountRequest<T>(user:User,path:string,{method='GET',body,signal}:{method?:string;body?:object;signal:AbortSignal},read:(response:Response)=>Promise<T>):Promise<T> {
  const token=await user.getIdToken();
  if(signal.aborted)throw new DOMException('Cancelled','AbortError');
  const controller=new AbortController();
  const abort=()=>controller.abort();
  signal.addEventListener('abort',abort);
  const timeout=setTimeout(abort,15000);
  try{
    const send=(token:string)=>fetch(new URL(path,apiUrl),{
      method,
      headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
      body:body&&JSON.stringify(body),
      signal:controller.signal,
      cache:'no-store',
    });
    let response=await send(token);
    // The API rejects unauthorized requests before reading or writing anything.
    if(response.status===401 && !controller.signal.aborted){
      const refreshed=await user.getIdToken(true);
      if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');
      response=await send(refreshed);
    }
    return await read(response);
  }finally{
    clearTimeout(timeout);
    signal.removeEventListener('abort',abort);
  }
}
