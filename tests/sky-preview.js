// Isolated emulator harness. Never included in the production bundle.
import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import api from '../src/services/api';
import LiveSkyScreen from '../src/screens/LiveSkyScreen';

api.defaults.adapter = async config => {
  let data;
  if (config.url === '/profile') {
    data = { displayName: 'Test Kullanıcı' };
  } else if (config.url === '/daily/sky') {
    data = {
      day: '2026-12-11', moonPhaseName: 'Hilal', moonSign: 'Koç', sunSign: 'Yay',
      moonIllumination: 20, mercuryRetrograde: false, summary: 'Test yorumudur.',
      scores: { love: 5, career: 5, intuition: 5, communication: 5 },
      planets: [
        { body: 'Sun', bodyTr: 'Güneş', sign: 'Yay', degree: 19, note: 'Güneş test yorumu.' },
        { body: 'Moon', bodyTr: 'Ay', sign: 'Koç', degree: 8, note: 'Ay test yorumu.' },
        { body: 'Saturn', bodyTr: 'Satürn', sign: 'Koç', degree: 12, note: 'Satürn test yorumu.' },
        { body: 'Uranus', bodyTr: 'Uranüs', sign: 'İkizler', degree: 4, note: 'Uranüs test yorumu.' },
      ],
    };
  } else if (config.url === '/sky/comets') {
    data = [{ name: 'Test Kuyruklu Yıldızı', raHours: 0, decDegrees: 0 }];
  } else if (config.url === '/sky/positions') {
    const response = await fetch('http://127.0.0.1:18761/api/v1/sky/positions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: config.data,
    });
    if (!response.ok) throw new Error('Local sky API failed');
    data = await response.json();
  } else {
    throw new Error(`Unexpected test request ${config.url}`);
  }
  return { data, status: 200, statusText: 'OK', headers: {}, config };
};

const Stack = createNativeStackNavigator();
export default function SkyPreview() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    AsyncStorage.setItem('faleyna.profile.extras.v1', JSON.stringify({ birthDate: '1995-04-10' }))
      .then(() => setReady(true));
  }, []);
  if (!ready) return <Text>Test hazırlanıyor</Text>;
  return <SafeAreaProvider><NavigationContainer><Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="LiveSky" component={LiveSkyScreen} />
  </Stack.Navigator></NavigationContainer></SafeAreaProvider>;
}
