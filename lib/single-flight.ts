/** Coalesce concurrent identical public requests within a warm instance; do not store results or errors. */
export class SingleFlight {
  private active = new Map<string,Promise<unknown>>()
  constructor(private readonly capacity=128){}
  run<T>(key:string,load:()=>Promise<T>):Promise<T>{
    const existing=this.active.get(key)
    if(existing)return existing as Promise<T>
    if(this.active.size>=this.capacity)return Promise.resolve().then(load)
    const pending=Promise.resolve().then(load)
    this.active.set(key,pending)
    const clear=()=>{if(this.active.get(key)===pending)this.active.delete(key)}
    pending.then(clear,clear)
    return pending
  }
}
