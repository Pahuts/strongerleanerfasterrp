/* Shared app navigation. Add <script src="app-nav.js"></script> straight after <body> on every page.
   It uses the page's own theme variables (--hero, --heroink, --d), so each page keeps its colours. */
(function(){
var P=[['index.html','Home'],['ronald-plan.html','Ronald'],['gaile-plan.html','Gaile'],['life-scenario.html','Budget']];
var here=location.pathname.split('/').pop()||'index.html';
var s=document.createElement('style');
s.textContent='.appnav{background:var(--hero,#10212e);color:var(--heroink,#f4f8fa);position:sticky;top:0;z-index:50;box-shadow:0 1px 0 rgba(0,0,0,.15)}'+
'.appnav div{max-width:960px;margin:0 auto;padding:6px 12px;display:flex;gap:4px;align-items:center;overflow-x:auto;scrollbar-width:none}'+
'.appnav a{color:inherit;text-decoration:none;font:700 17px/1 var(--d,sans-serif);letter-spacing:.02em;padding:9px 12px;border-radius:999px;white-space:nowrap;opacity:.8}'+
'.appnav a:hover{opacity:1;background:rgba(255,255,255,.1)}.appnav a[aria-current="page"]{opacity:1;background:rgba(255,255,255,.18)}'+
'.appnav .brand{font-weight:800;opacity:1;margin-right:auto;padding-left:0}'+
'.appnav a:focus-visible{outline:3px solid currentColor;outline-offset:1px}';
document.head.appendChild(s);
var n=document.createElement('nav');n.className='appnav';n.setAttribute('aria-label','Pages');
n.innerHTML='<div><a class="brand" href="index.html">SLF</a>'+P.slice(1).map(function(p){
  return '<a href="'+p[0]+'"'+(p[0]==here?' aria-current="page"':'')+'>'+p[1]+'</a>'}).join('')+'</div>';
document.body.insertBefore(n,document.body.firstChild);
})();
