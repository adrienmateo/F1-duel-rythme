/* ======================= Son du jeu caché : moteur V6 turbo hybride de synthèse
   Aucun fichier audio : chaque explosion des 6 cylindres est une impulsion de pression qui passe par deux collecteurs,
   la turbine puis un échappement simulé comme un vrai tube ; s'y ajoutent le sifflement du turbo, le moteur électrique
   et la boîte. Réglages validés sur l'artefact « Banc moteur V10 » (devenu V6 turbo). Le calcul tourne dans un AudioWorklet
   (fil audio séparé), avec repli sur un ScriptProcessor si le navigateur refuse le module. */
const ARC_SON_P = { pitch: 1, rough: 0.4, rasp: 0.3, turbo: 0.45, ers: 0.3, whine: 0.15 }, ARC_SON_LP = 0.4, ARC_SON_VERB = 0.3, ARC_SON_VOL = 0.6;
const ARC_SON_DSP = `class EngineDSP{
constructor(fs){this.fs=fs;this.ph=0;this.rpm=4500;this.tr=4500;this.thr=0;this.tt=0;this.cut=0;this.blip=0;this.v=0;this.tv=0;this.brk=0;this.bk=0;
  this.p={pitch:1,rough:0.4,rasp:0.3,turbo:0.45,ers:0.3,whine:0.15};
  this.age=new Float32Array(6).fill(9);this.amp=new Float32Array(6);
  this.imb=[0.15,-0.25,0.3,-0.1,0.2,-0.3];
  this.L=[new Float32Array(1024),new Float32Array(1024),new Float32Array(2048)];this.wi=0;
  this.D=[Math.round(2*0.38/343*fs),Math.round(2*0.43/343*fs),Math.round(2*0.78/343*fs)];
  this.lz=[0,0,0];this.tb=0;this.prev=0;this.dc=0;this.n1=0;this.n2=0;this.dr=0;this.dr2=0;this.ts=0;this.wt=0;this.we=0;this.wg=0}
set(m){if('rpm'in m)this.tr=m.rpm;if('thr'in m)this.tt=m.thr;if('cut'in m)this.cut=m.cut;if('blip'in m)this.blip=m.blip;if('v'in m)this.tv=m.v;if('brk'in m)this.brk=m.brk;if('boost'in m)this.boost=m.boost;if(m.p)Object.assign(this.p,m.p)}
render(o,n){const fs=this.fs,p=this.p,dt=1/fs,TAU=6.2832;
  for(let s=0;s<n;s++){
    this.rpm+=(this.tr-this.rpm)*0.003;this.thr+=(this.tt-this.thr)*0.002;this.v+=(this.tv-this.v)*0.001;this.bk+=(this.brk-this.bk)*0.001;
    if(this.cut>0)this.cut-=dt;let te=this.thr;if(this.blip>0){this.blip-=dt;te=Math.max(te,0.85)}
    this.dr+=(Math.random()-0.5)*0.02;this.dr*=0.9997;this.dr2+=(this.dr-this.dr2)*0.001;
    const rp=this.rpm*p.pitch,dph=rp*(1+p.rough*0.01*this.dr2)/120/fs,pp=this.ph;this.ph+=dph;if(this.ph>=1)this.ph-=1;
    this.n1+=((Math.random()*2-1)-this.n1)*0.25;this.n2+=((Math.random()*2-1)-this.n2)*0.1;
    let a=0,b=0;
    for(let i=0;i<6;i++){
      let c=this.ph+i/6;c-=Math.floor(c);let q=pp+i/6;q-=Math.floor(q);
      if(c<q){let amp=(0.2+0.8*te)*(1+p.rough*0.3*this.imb[i])*(1+p.rough*0.25*(Math.random()-0.5));
        if(this.cut>0)amp*=0.06;
        if(this.rpm>14800&&Math.random()<0.45)amp*=0.05;
        if(this.thr<0.15&&rp>6500&&Math.random()<p.rasp*(this.blip>0?0.25:0.05))amp=1.1+Math.random()*0.9;   // claquements en frein moteur
        this.amp[i]=amp;this.age[i]=-Math.random()*0.01*p.rough}
      const x=this.age[i];
      if(x>=0&&x<0.4){const e=x<0.01?Math.sin(x/0.01*1.5708):Math.exp(-(x-0.01)/0.05);
        const v=this.amp[i]*e*(1+p.rasp*0.8*this.n1);
        if(i&1)b+=v;else a+=v}
      this.age[i]+=dph}
    const w=this.wi;let m=0;
    for(let k=0;k<2;k++){const Lk=this.L[k],d=Lk[(w-this.D[k])&1023];this.lz[k]+=(d-this.lz[k])*0.5;const yk=(k?b:a)-0.5*this.lz[k];Lk[w&1023]=yk;m+=yk}
    this.tb+=(m-this.tb)*0.2;                                   // turbine : adoucit les impulsions
    const wg=(m-this.tb)*p.rasp*0.5*(0.2+this.thr)+p.rasp*0.06*this.thr*this.n2; // wastegate : un peu de rugosité
    const T=this.L[2],dT=T[(w-this.D[2])&2047];this.lz[2]+=(dT-this.lz[2])*0.35;const y=this.tb+wg-0.6*this.lz[2];T[w&2047]=y;this.wi=(w+1)&2047;
    const rad=y-this.prev;this.prev=y;let sig=0.8*y+0.25*rad;
    this.dc+=(sig-this.dc)*0.001;sig-=this.dc;
    const tgt=this.thr*Math.min(1,rp/12000);this.ts+=(tgt-this.ts)*(tgt>this.ts?0.00007:0.00004);   // régime du turbo, avec un peu de retard
    this.wt+=(2600+this.ts*4200)*dt;if(this.wt>1)this.wt-=1;
    sig+=p.turbo*0.05*this.ts*Math.sin(this.wt*TAU)*(1+0.25*this.n1);
    const fe=150+this.v*24;this.we+=fe*dt;if(this.we>1)this.we-=1;          // moteur électrique (MGU-K)
    const ea=p.ers*0.05*Math.min(1,this.v/15)*(0.2*this.thr+0.3*(1-this.thr)+0.25*this.bk+0.9*(this.boost||0)*this.thr);
    sig+=ea*(Math.sin(this.we*TAU)+0.35*Math.sin(this.we*2*TAU)+0.15*Math.sin(this.we*3*TAU));
    this.wg+=rp/60*2.4*dt;if(this.wg>1)this.wg-=1;
    sig+=p.whine*0.05*Math.sin(this.wg*TAU)*(0.4+0.6*this.thr)*(rp/15000);
    o[s]=Math.tanh(sig*0.9)*0.85}}
}`;
function arcSon() {
  let ctx = null, N = {}, send = () => {}, ready = false, on = true, live = false;
  const WK = ARC_SON_DSP + "registerProcessor('arc-v6',class extends AudioWorkletProcessor{constructor(){super();this.d=new EngineDSP(sampleRate);this.port.onmessage=e=>this.d.set(e.data)}process(i,o){const c=o[0][0];this.d.render(c,c.length);return true}})";
  const ir = () => { const len = Math.floor(ctx.sampleRate * 1.1), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 5) * (t < 0.012 ? 0 : 1); }
      [0.023, 0.041, 0.067, 0.11].forEach((t, j) => { d[Math.floor((t + c * 0.004) * ctx.sampleRate)] += 0.5 / (j + 1); }); } return b; };
  async function engine() {
    try { const url = URL.createObjectURL(new Blob([WK], { type: "application/javascript" })); await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
      const n = new AudioWorkletNode(ctx, "arc-v6", { numberOfInputs: 0, outputChannelCount: [1] }); send = (m) => n.port.postMessage(m); return n; }
    catch { const E = new Function(ARC_SON_DSP + ";return EngineDSP")(), d = new E(ctx.sampleRate), n = ctx.createScriptProcessor(1024, 0, 1);
      n.onaudioprocess = (ev) => d.render(ev.outputBuffer.getChannelData(0), ev.outputBuffer.length); send = (m) => d.set(m); N.keep = n; return n; } }
  async function build() {
    N.eng = await engine(); send({ p: ARC_SON_P });
    N.hp = ctx.createBiquadFilter(); N.hp.type = "highpass"; N.hp.frequency.value = 45;
    N.lp = ctx.createBiquadFilter(); N.lp.type = "lowpass"; N.lp.Q.value = 0.6; N.lp.frequency.value = 2500;
    N.comp = ctx.createDynamicsCompressor(); N.comp.threshold.value = -12; N.comp.ratio.value = 3;
    N.verb = ctx.createConvolver(); N.verb.buffer = ir(); N.wet = ctx.createGain(); N.wet.gain.value = ARC_SON_VERB * 0.5;
    N.master = ctx.createGain(); N.master.gain.value = 0;
    N.eng.connect(N.hp); N.hp.connect(N.lp); N.lp.connect(N.comp); N.comp.connect(N.master); N.comp.connect(N.verb); N.verb.connect(N.wet); N.wet.connect(N.master); N.master.connect(ctx.destination);
    ready = true; }
  return {
    // À appeler pendant un clic ou une touche (sinon le navigateur garde le son bloqué)
    start() { if (!on) return; try { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); build().catch(() => {}); } if (ctx.state !== "running") ctx.resume(); live = true; } catch {} },
    // Appelé à chaque image : régime, gaz, frein, vitesse (m/s), passage montant (cut) ou descendant (blip)
    update(s) { if (!ready || !live) return; const t = ctx.currentTime, m = { rpm: Math.round(s.rpm), thr: s.thr, brk: s.brk, v: Math.max(0, s.v), boost: s.boost || 0 };
      if (s.cut) m.cut = 0.03; if (s.blip) m.blip = 0.09; send(m);
      const r = s.rpm / 15000; N.lp.frequency.setTargetAtTime(1600 + r * 1500 + s.thr * (2000 + ARC_SON_LP * 8000), t, 0.04);
      N.master.gain.setTargetAtTime(on ? ARC_SON_VOL * (s.quiet ? 0.35 : 1) : 0, t, 0.08); },
    pause() { live = false; try { if (ctx && ctx.state === "running") ctx.suspend(); } catch {} },
    setOn(v) { on = !!v; if (!on) this.pause(); },
    close() { live = false; ready = false; try { ctx && ctx.close(); } catch {} ctx = null; },
  };
}
