import React, {useEffect,useRef,useState} from 'react';
import {Modal,Pressable,SafeAreaView,ScrollView,Text,View} from 'react-native';
import {loadSession} from './api';
import AuthScreen from './AuthScreen';
import Catalog from './Catalog';
import {Action,Daily,DailyCard,signs} from './Daily';
import {beforeDailyOpen,preloadDailyAd} from './dailyAd';
import {apiBase} from './environment';
import HistoryWallet from './HistoryWallet';
import {ui} from './theme';

export default function App(){
  const [page,setPage]=useState(null);
  const [tab,setTab]=useState('home');
  const [session,setSession]=useState(null);
  const [activeReadingId,setActiveReadingId]=useState(null);
  const opening=useRef(false);
  useEffect(()=>{
    preloadDailyAd();
    loadSession().then(setSession);
  },[]);
  async function openDaily(kind){
    if(opening.current)return;
    opening.current=true;
    try {await beforeDailyOpen(kind); setPage(kind);} finally {opening.current=false;}
  }
  function back(){
    setPage(current=>signs.some(sign=>sign.id===current)?'signs':null);
  }
  return <SafeAreaView style={ui.safe}><ScrollView contentContainerStyle={ui.page}>
    <Text style={ui.brand}>Faleyna</Text>
    {tab==='home' && <>
      <Text accessibilityRole="header" style={ui.title}>Bugün</Text>
      <View style={ui.card}>
        <Action title="Günün niyeti" onPress={()=>openDaily('intention')}/>
        <Action title="Günlük burç" onPress={()=>setPage('signs')}/>
        <Action title="Yorum seç" onPress={()=>setPage('catalog')}/>
        <Action title="Günün kartı" onPress={()=>setPage('daily-card')}/>
        <Action title="Geçmiş ve cüzdan" onPress={()=>setPage('history')}/>
        <Action title="Hesap ve destek" onPress={()=>setPage('auth')}/>
      </View>
      <Text style={ui.muted}>Yorumlar eğlence amaçlı olarak otomatik üretilir. İlk sürüm 18+ içindir.</Text>
    </>}
    {tab==='catalog' && <Catalog baseUrl={apiBase} session={session} onSessionChange={setSession} onBooked={id=>{setActiveReadingId(id);setTab('history');}}/>}
    {tab==='history' && <HistoryWallet session={session} onSessionChange={setSession} initialReadingId={activeReadingId}/>}
    {tab==='auth' && <AuthScreen session={session} onSessionChange={setSession}/>}
  </ScrollView>
  <View style={ui.tabBar}>
    {[['home','Bugün'],['catalog','Katalog'],['history','Geçmiş'],['auth','Hesap']].map(([key,label])=>(
      <Pressable key={key} accessibilityRole="tab" accessibilityState={{selected:tab===key}}
        onPress={()=>setTab(key)} style={[ui.tabButton,tab===key && ui.tabActive]}>
        <Text style={[ui.tabText,tab===key && ui.tabTextActive]}>{label}</Text>
      </Pressable>
    ))}
  </View>
  <Modal visible={page!==null} animationType="slide" presentationStyle="pageSheet"
    onRequestClose={back} onDismiss={()=>{}}>
    <SafeAreaView style={ui.safe}><ScrollView contentContainerStyle={ui.page}>
      <Action title="Geri" onPress={back}/>
      {page==='catalog'?<Catalog baseUrl={apiBase} session={session} onSessionChange={setSession} onBooked={id=>{setActiveReadingId(id);setPage('history');}}/>
      :page==='signs'?<>
        <Text accessibilityRole="header" style={ui.title}>Burcunu seç</Text>
        {signs.map(sign=><Action key={sign.id} title={sign.name} onPress={()=>openDaily(sign.id)}/>)}
      </>
      :page==='daily-card'?<DailyCard session={session} onSessionChange={setSession}/>
      :page==='history'?<HistoryWallet session={session} onSessionChange={setSession} initialReadingId={activeReadingId}/>
      :page==='auth'?<AuthScreen session={session} onSessionChange={setSession}/>
      :page?<Daily key={page} kind={page}/>:null}
    </ScrollView></SafeAreaView>
  </Modal></SafeAreaView>;
}
