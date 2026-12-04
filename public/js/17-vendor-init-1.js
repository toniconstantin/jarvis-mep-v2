var pE=Object.create;
var Hx=Object.defineProperty;
var mE=Object.getOwnPropertyDescriptor;
var gE=Object.getOwnPropertyNames;
var yE=Object.getPrototypeOf,vE=Object.prototype.hasOwnProperty;
var tr=(t,e)=>()=>(t&&(e=t(t=0)),e);
var Vx=(t,e)=>()=>(e||t((e={exports:{}}).exports,e),e.exports);
var xE=(t,e,n,s)=>{if(e&&typeof e=="object"||typeof e=="function")for(let i of gE(e))!vE.call(t,i)&&i!==n&&Hx(t,i,{get:()=>e[i],enumerable:!(s=mE(e,i))||s.enumerable});return t};
var bE=(t,e,n)=>(n=t!=null?pE(yE(t)):{},xE(e||!t||!t.__esModule?Hx(n,"default",{value:t,enumerable:!0}):n,t));
