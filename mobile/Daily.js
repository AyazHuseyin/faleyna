import React, {useEffect,useState} from 'react';
import {ActivityIndicator,AppState,Pressable,Share,Text,View} from 'react-native';
import {apiRequest} from './api';
import {apiBase} from './environment';
import {noteIntentionRead} from './dailyAd';
import {ui} from './theme';

export const signs=[{"id":"koc","name":"Koç"},{"id":"boga","name":"Boğa"},{"id":"ikizler","name":"İkizler"},{"id":"yengec","name":"Yengeç"},{"id":"aslan","name":"Aslan"},{"id":"basak","name":"Başak"},{"id":"terazi","name":"Terazi"},{"id":"akrep","name":"Akrep"},{"id":"yay","name":"Yay"},{"id":"oglak","name":"Oğlak"},{"id":"kova","name":"Kova"},{"id":"balik","name":"Balık"}];
const cache=new Map();

export function Action({title,onPress}) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={{minHeight:48,paddingVertical:12,paddingHorizontal:16,borderRadius:14,backgroundColor:'#eddfec',marginVertical:3}}>
    <Text style={{fontSize:17,fontWeight:'600',color:'#512752'}}>{title}</Text>
  </Pressable>;
}
export function Daily({kind}) {
  const [attempt,refresh]=useState(0);
  const [item,setItem]=useState(null);
  const [error,setError]=useState(false);
  const [shareFailed,setShareFailed]=useState(false);
  useEffect(()=>{
    const subscription=AppState.addEventListener('change',status=>{
      if(status==='active') refresh(n=>n+1);
    });
    return ()=>subscription.remove();
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    let active=true, rollover;
    const timeout=setTimeout(()=>controller.abort(),10000);
    setError(false); setItem(null); setShareFailed(false);
    async function read() {
      try {
        let data=cache.get(kind);
        if(!data || Date.parse(data.expiresAt)<=Date.now()){
          const response=await fetch(apiBase+'/api/v1/daily/'+kind+'?locale=tr',{signal:controller.signal});
          if(!response.ok)throw Error();
          data=await response.json();
          if(!data.body || !Number.isFinite(Date.parse(data.expiresAt)))throw Error();
          cache.set(kind,data);
        }
        if(!active)return;
        setItem(data);
        if(kind==='intention')noteIntentionRead();
        rollover=setTimeout(()=>refresh(n=>n+1),Math.max(1000,Date.parse(data.expiresAt)-Date.now()+100));
      } catch {if(active)setError(true);}
      finally {clearTimeout(timeout);}
    }
    read();
    return ()=>{active=false; controller.abort();clearTimeout(timeout);clearTimeout(rollover);};
  },[kind,attempt]);
  const title=kind==='intention'?'Günün niyeti':signs.find(s=>s.id===kind)?.name+' · Günlük burç';
  return <View style={{gap:12}}>
    <Text accessibilityRole="header" style={{fontSize:28,color:'#38213c',fontWeight:'600'}}>{title}</Text>
    {item ? <>
      <Text>{item.day}</Text><Text testID="daily-body" style={{fontSize:21,lineHeight:31,color:'#38213c'}}>{item.body}</Text>
      <Action title="Paylaş" onPress={async()=>{try {await Share.share({message:title+'\n'+item.body});}catch {setShareFailed(true);}}}/>
      {shareFailed && <Text>Paylaşım penceresi açılamadı.</Text>}
    </> : error ? <><Text>İçerik alınamadı.</Text><Action title="Tekrar dene" onPress={()=>refresh(n=>n+1)}/></> : <ActivityIndicator accessibilityLabel="Yükleniyor"/>}
  </View>;
}


export function DailyCard({session, onSessionChange}) {
  const [draw, setDraw] = useState(null);
  const [error, setError] = useState('');

  async function openCard() {
    if (!session) {
      setError('Günün kartını açmak için Hesap ekranından giriş yapmalısın.');
      return;
    }
    setError('');
    try {
      const res = await apiRequest('/daily/card', {method: 'POST', body: {}, session, onSessionChange});
      setDraw(res);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.heading}>Günün kartı</Text>
      {draw ? (
        <>
          <Text style={ui.muted}>{draw.day} · {draw.alreadyDrawn ? 'Bugünkü kartın' : 'Yeni çekim'}</Text>
          <Text style={ui.title}>{draw.card}</Text>
          <Action title="Paylaş" onPress={() => Share.share({message: `Günün kartı · ${draw.card}`})} />
        </>
      ) : (
        <>
          <Text style={ui.body}>Kartın kapalı. Aynı gün tekrar açmak ikinci hak tüketmez.</Text>
          <Action title="Kartı aç" onPress={openCard} />
        </>
      )}
      {!!error && <Text style={ui.error}>{error}</Text>}
    </View>
  );
}
