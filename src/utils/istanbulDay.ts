import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

function currentIstanbulDay() {
  return Math.floor((Date.now() + 3 * 60 * 60 * 1000) / 86400000);
}

export function useIstanbulDay() {
  const [day, setDay] = useState(currentIstanbulDay);
  useEffect(() => {
    const refresh = () => setDay(currentIstanbulDay());
    const timer = setInterval(refresh, 60000);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => { clearInterval(timer); listener.remove(); };
  }, []);
  return day;
}
