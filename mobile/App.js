import React, {useEffect,useRef,useState} from 'react';
import {Modal,SafeAreaView,ScrollView,StyleSheet,Text,View} from 'react-native';
import Catalog from './Catalog';
import {Action,Daily,signs} from './Daily';
import {beforeDailyOpen,preloadDailyAd} from './dailyAd';
import {apiBase} from './environment';

export default function App(){
  const [page,setPage]=useState(null);
  const opening=useRef(false);
  useEffect(()=>{preloadDailyAd();},[]);
  async function openDaily(kind){
    if(opening.current)return;
    opening.current=true;
    try {await beforeDailyOpen(kind); setPage(kind);} finally {opening.current=false;}
  }
  function back(){
    setPage(current=>signs.some(sign=>sign.id===current)?'signs':null);
  }
  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.page}>
    <Text style={styles.brand}>Faleyna</Text>
    <Text accessibilityRole="header" style={styles.title}>Bugün</Text>
    <View style={styles.section}>
      <Action title="Günün niyeti" onPress={()=>openDaily('intention')}/>
      <Action title="Günlük burç" onPress={()=>setPage('signs')}/>
      <Action title="Yorum seç" onPress={()=>setPage('catalog')}/>
    </View>
  </ScrollView><Modal visible={page!==null} animationType="slide" presentationStyle="pageSheet"
    onRequestClose={back} onDismiss={()=>{}}>
    <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.page}>
      <Action title="Geri" onPress={back}/>
      {page==='catalog'?<Catalog baseUrl={apiBase}/>:page==='signs'?<>
        <Text accessibilityRole="header" style={styles.title}>Burcunu seç</Text>
        {signs.map(sign=><Action key={sign.id} title={sign.name} onPress={()=>openDaily(sign.id)}/>)}
      </>:page?<Daily key={page} kind={page}/>:null}
    </ScrollView></SafeAreaView>
  </Modal></SafeAreaView>;
}
const styles=StyleSheet.create({
  safe:{flex:1,backgroundColor:'#f6f1e9'},page:{padding:24,gap:12},
  brand:{fontSize:18,color:'#613566'},title:{fontSize:32,fontWeight:'600',color:'#38213c'},
  section:{borderRadius:24,padding:18,backgroundColor:'#fffcf7',gap:8},
});
