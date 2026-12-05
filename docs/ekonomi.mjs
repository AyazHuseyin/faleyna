// Aylık USD senaryosu. Ürün fiyatı veya muhasebe beyanı değildir.
export function estimate(n, changes={}) {
  const p={textTokens:650,imageTokens:950,imageShare:0.30,outputTokens:480,
    inputRate:0.10,outputRate:0.40,audioMinutes:0,audioCostPerMinute:0.01,
    paidShare:0.15,amethysts:10,packAmethysts:100,packGross:3,commission:0.15,
    indirectTax:0.20,refunds:0.02,adOffers:0.5,fill:0.7,adEcpm:2,
    host:12,backupGb:5,storagePerGb:0.025, ...changes};
  const gross=n*p.paidShare*p.amethysts/p.packAmethysts*p.packGross*(1-p.refunds);
  const indirect=gross-gross/(1+p.indirectTax);
  const store=(gross-indirect)*p.commission;
  const advertising=n*p.adOffers*p.fill*p.adEcpm/1000;
  const text=n*(p.textTokens*p.inputRate+p.outputTokens*p.outputRate)/1e6;
  const images=n*p.imageShare*p.imageTokens*p.inputRate/1e6;
  const audio=n*p.audioMinutes*p.audioCostPerMinute;
  const storage=p.backupGb*p.storagePerGb;
  const contribution=gross-indirect-store+advertising-text-images-audio-storage-p.host;
  return {n,gross,indirect,store,advertising,text,images,audio,host:p.host,storage,contribution};
}
if(import.meta.url===new URL(process.argv[1], 'file:///').href || process.argv[1]?.endsWith('ekonomi.mjs')){
  for(const volume of [100,1000,10000]){
    const base=estimate(volume), stress=estimate(volume,{commission:0.30,paidShare:0.05,fill:0.3});
    console.log(volume, ...[base.gross,base.indirect,base.store,base.advertising,base.text,base.images,base.audio,base.contribution,stress.contribution].map(v=>v.toFixed(4)));
  }
}
