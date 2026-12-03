export interface Msg{id:string;ts:number;sender:string;text:string;system?:boolean;media?:boolean;edited?:boolean;replyTo?:string;replyConf?:number}
/** baseTs = file's last-modified time, used only by undated formats. */
export interface ParserPlugin{name:string;detect(file:string,text:string):boolean;parse(text:string,baseTs?:number):Msg[]}
