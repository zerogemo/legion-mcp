import {readFileSync} from 'node:fs';
import {run} from './engine.mjs';
function read(arg){return JSON.parse(readFileSync(arg==='-'?0:arg,'utf8'));}
try{
 const args=process.argv.slice(2);
 if(args.length<1||args.length>2)throw new Error('Usage: node cli.mjs SNAPSHOT.json [PREVIOUS-RESULT.json]; use - for stdin');
 const s=read(args[0]);const p=args[1]?read(args[1]).state:null;
 if(args[1]&&!p)throw new Error('Previous result has no state');
 process.stdout.write(JSON.stringify(run(s,p),null,2)+'\n');
}catch(e){console.error(e.message);process.exitCode=2;}
