import { createServer } from 'vite';
const server=await createServer({configFile:'vite.config.ts',server:{host:'127.0.0.1',port:Number(process.env.PORT??1483),strictPort:true,fs:{allow:[process.cwd(),'C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/work/oos-integratie-2026-11-16-9635']}}});
await server.listen();console.log('issue399-ready',server.resolvedUrls);
