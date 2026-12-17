// src/components/ProfileTabs/ProfileInfoTab.tsx
import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Modal,
  InteractionManager,
} from 'react-native';
import DatePicker from 'react-native-date-picker';
import { getProfile, updateProfile } from '../../services/userService';
import SweetAlert from '../SweetAlert';
import Loader from '../Loader';
import SelectPicker from '../SelectPicker';
import cityData from '../../utils/cityData.json';
import eventBus from '../../utils/eventBus';
import {
  formatLocalHM,
  getMissingProfileFields,
  normalizeIncomingBirthDate,
  profileCalendarDay,
  toTodayTimeDate,
} from '../../utils/profileBirthDate';

type ProfileInfoTabProps = {
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
};

function pad(n: number) { return n < 10 ? `0${n}` : `${n}`; }
function toYMD(d: Date) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function toHM(d: Date) { return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }

/** "YYYY-MM-DDTHH:mm" → Date (LOKAL). new Date(y, m-1, d, hh, mm) */
function parseDatePart(s?: string): Date {
  if (!s) return new Date();
  const [dPart, tPart] = s.split('T');
  if (!dPart) return new Date();
  const [yStr, mStr, dStr] = dPart.split('-');
  const [hhStr = '0', mmStr = '0'] = (tPart || '').split(':');

  const y = parseInt(yStr, 10);
  const m = Math.max(1, parseInt(mStr || '1', 10)) - 1;
  const d = Math.max(1, parseInt(dStr || '1', 10));
  const hh = parseInt(hhStr, 10) || 0;
  const mm = parseInt(mmStr, 10) || 0;

  return new Date(y, m, d, hh, mm, 0, 0);
}

export default function ProfileInfoTab({ setLoading }: ProfileInfoTabProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');

  // 🔸 Tek gerçek kaynak: "YYYY-MM-DDTHH:mm"
  const [birthDate, setBirthDate] = useState(''); 
  const [birthCity, setBirthCity] = useState('');

  const [gender, setGender] = useState('');
  const [relationship, setRelationship] = useState('');
  const [jobStatus, setJobStatus] = useState('');

  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [localLoading, setLocalLoading] = useState(false);

  const [openDate, setOpenDate] = useState(false);
  const [openTime, setOpenTime] = useState(false);

  // Picker geçici state’leri (sadece UI için)
  const [tmpDate, setTmpDate] = useState<Date>(new Date());
  const [tmpTime, setTmpTime] = useState<Date>(new Date());

  // Momentum sırasında son değeri kaçırmamak için
  const lastPickedDateRef = useRef<Date>(new Date());
  const lastPickedTimeRef = useRef<Date>(new Date());

  const hasBirth = birthDate.length > 0;
  const parsedDisplay = hasBirth ? parseDatePart(birthDate) : undefined;
  const showDate = profileCalendarDay(birthDate);
  const showTime = hasBirth && parsedDisplay ? toHM(parsedDisplay) : '';
  const missingFields = getMissingProfileFields({
    birthDate,
    birthCity,
    gender,
    relationshipStatus: relationship,
    jobStatus,
  });

  useEffect(() => {
    const loadProfile = async () => {
      try {
        setLocalLoading(true);
        const data = await getProfile();

        setFullName(data?.fullName ?? '');
        setEmail(data?.email ?? '');

        const normalized = normalizeIncomingBirthDate(data?.birthDate);
        setBirthDate(normalized);
        setBirthCity(data?.birthCity ?? '');

        const initialDate = normalized ? parseDatePart(normalized) : new Date();
        const initialTime = normalized ? toTodayTimeDate(normalized) : toTodayTimeDate(new Date());
        setTmpDate(initialDate);
        setTmpTime(initialTime);
        lastPickedDateRef.current = initialDate;
        lastPickedTimeRef.current = initialTime;

        setGender(data?.gender ?? '');
        setRelationship(data?.relationshipStatus ?? '');
        setJobStatus(data?.jobStatus ?? '');
      } catch {
        setAlertMessage('Profil bilgileri alınamadı.');
        setAlertVisible(true);
      } finally {
        setLocalLoading(false);
      }
    };

    loadProfile();
  }, []);

  const onPickDatePress = () => {
    const d = hasBirth ? parseDatePart(birthDate) : new Date();
    const safeDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0);
    setTmpDate(safeDate);
    lastPickedDateRef.current = safeDate;
    setOpenDate(true);
  };
  const onPickTimePress = () => {
    const t = hasBirth ? toTodayTimeDate(birthDate) : toTodayTimeDate(new Date());
    setTmpTime(t);
    lastPickedTimeRef.current = t;
    setOpenTime(true);
  };

  const handleSave = async () => {
    setLocalLoading(true);
    setLoading(true);
    try {
      const payload = {
        birthDate: birthDate, // yalnızca "YYYY-MM-DDTHH:mm"
        birthCity,
        gender,
        relationshipStatus: relationship,
        jobStatus,
      };

      const result = await updateProfile(payload);
      eventBus.emit('profileGuncellendi', undefined);
      setAlertMessage(result?.message || 'Profil güncellendi.');
    } catch {
      setAlertMessage('Profil güncellenirken hata oluştu.');
    } finally {
      setLocalLoading(false);
      setLoading(false);
      setAlertVisible(true);
    }
  };

  return (
    <View style={{ flex: 1, position: 'relative' }}>
      {localLoading && <Loader visible={true} />}

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {!localLoading && missingFields.length > 0 && (
          <View style={styles.missingNoticeBox}>
            <Text style={styles.missingNoticeTitle}>
              Profilin eksik ({missingFields.length} alan)
            </Text>
            <Text style={styles.missingNoticeText}>
              Sana özel gökyüzü, burç ve fal yorumlarının eksiksiz açılması için şu bilgileri tamamla:{' '}
              {missingFields.join(', ')}.
            </Text>
          </View>
        )}

        <Text style={styles.label}>Ad Soyad</Text>
        <TextInput value={fullName} editable={false} style={styles.disabledInput} />

        <Text style={styles.label}>E-posta</Text>
        <TextInput value={email} editable={false} style={styles.disabledInput} />

        <Text style={styles.label}>Doğum Tarihi</Text>
        <Pressable onPress={onPickDatePress} style={styles.input}>
          <Text>{showDate || 'Tarih seçiniz'}</Text>
        </Pressable>

        <Text style={styles.label}>Doğum Saati</Text>
        <Pressable onPress={onPickTimePress} style={styles.input}>
          <Text>{showTime || 'Saat seçiniz'}</Text>
        </Pressable>

        <SelectPicker
          label="Doğum İli"
          placeholder="İl seçiniz"
          selectedValue={birthCity}
          onValueChange={(v) => setBirthCity(String(v))}
          items={cityData.map(city => ({ label: city.il, value: city.il }))}
          containerStyle={styles.pickerField}
          labelStyle={styles.label}
          inputStyle={styles.pickerInput}
        />

        <SelectPicker
          label="Cinsiyet"
          placeholder="Seçiniz"
          selectedValue={gender}
          onValueChange={(v) => setGender(String(v))}
          items={[
            { label: 'Kadın', value: 'Kadın' },
            { label: 'Erkek', value: 'Erkek' },
            { label: 'Belirtmek istemiyorum', value: 'Belirtmek istemiyorum' },
          ]}
          containerStyle={styles.pickerField}
          labelStyle={styles.label}
          inputStyle={styles.pickerInput}
        />

        <SelectPicker
          label="İlişki Durumu"
          placeholder="Seçiniz"
          selectedValue={relationship}
          onValueChange={(v) => setRelationship(String(v))}
          items={[
            { label: 'İlişkisi var', value: 'İlişkisi var' },
            { label: 'Nişanlı', value: 'Nişanlı' },
            { label: 'Evli', value: 'Evli' },
            { label: 'İlişkisi yok', value: 'İlişkisi yok' },
            { label: 'Boşanmış', value: 'Boşanmış' },
            { label: 'Dul', value: 'Dul' },
            { label: 'Platonik', value: 'Platonik' },
            { label: 'Ayrılmış', value: 'Ayrılmış' },
          ]}
          containerStyle={styles.pickerField}
          labelStyle={styles.label}
          inputStyle={styles.pickerInput}
        />

        <SelectPicker
          label="İş Durumu"
          placeholder="Seçiniz"
          selectedValue={jobStatus}
          onValueChange={(v) => setJobStatus(String(v))}
          items={[
            { label: 'Çalışıyor', value: 'Çalışıyor' },
            { label: 'Okuyor', value: 'Okuyor' },
            { label: 'İş arıyor', value: 'İş arıyor' },
            { label: 'İlgilenmiyor', value: 'İlgilenmiyor' },
            { label: 'İş sahibi', value: 'İş sahibi' },
          ]}
          containerStyle={styles.pickerField}
          labelStyle={styles.label}
          inputStyle={styles.pickerInput}
        />

        <Pressable onPress={handleSave} style={styles.saveButton}>
          <Text style={styles.saveButtonText}>Kaydet</Text>
        </Pressable>

        <SweetAlert
          visible={alertVisible}
          message={alertMessage}
          onClose={() => setAlertVisible(false)}
        />
      </ScrollView>

      {/* 📅 Tarih */}
      <Modal visible={openDate} transparent animationType="fade" onRequestClose={() => setOpenDate(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Tarih Seçiniz</Text>

            <DatePicker
              date={tmpDate}
              mode="date"
              maximumDate={new Date()}
              locale="tr"
              onDateChange={(d) => { setTmpDate(d); lastPickedDateRef.current = d; }}
              theme="light"
            />

            <View style={styles.modalButtonsRow}>
              <Pressable style={[styles.btn, styles.btnCancel]} onPress={() => setOpenDate(false)}>
                <Text style={styles.btnCancelText}>İptal</Text>
              </Pressable>
              <Pressable
                style={[styles.btn, styles.btnConfirm]}
                onPress={() => {
                  InteractionManager.runAfterInteractions(() => {
                    const finalDate = lastPickedDateRef.current || tmpDate;
                    setTmpDate(finalDate);
                    const baseTime = hasBirth ? toTodayTimeDate(birthDate) : (lastPickedTimeRef.current || tmpTime);
                    const newStr = `${toYMD(finalDate)}T${formatLocalHM(baseTime)}`;
                    setBirthDate(newStr);
                    setOpenDate(false);
                  });
                }}
              >
                <Text style={styles.btnConfirmText}>Tamam</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ⏰ Saat */}
      <Modal visible={openTime} transparent animationType="fade" onRequestClose={() => setOpenTime(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Saat Seçiniz</Text>

            <DatePicker
              date={tmpTime}
              mode="time"
              is24hourSource="locale"
              locale="tr"
              onDateChange={(d) => {
                const normalizedTime = toTodayTimeDate(d);
                setTmpTime(normalizedTime);
                lastPickedTimeRef.current = normalizedTime;
              }}
              theme="light"
            />

            <View style={styles.modalButtonsRow}>
              <Pressable style={[styles.btn, styles.btnCancel]} onPress={() => setOpenTime(false)}>
                <Text style={styles.btnCancelText}>İptal</Text>
              </Pressable>
              <Pressable
                style={[styles.btn, styles.btnConfirm]}
                onPress={() => {
                  InteractionManager.runAfterInteractions(() => {
                    const finalTime = toTodayTimeDate(lastPickedTimeRef.current || tmpTime);
                    setTmpTime(finalTime);
                    const baseDate = lastPickedDateRef.current || tmpDate;
                    const newStr = `${toYMD(baseDate)}T${formatLocalHM(finalTime)}`;
                    setBirthDate(newStr);
                    setOpenTime(false);
                  });
                }}
              >
                <Text style={styles.btnConfirmText}>Tamam</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%' },
  content: { width: '100%', paddingHorizontal: 10 },
  missingNoticeBox: {
    backgroundColor: '#f4ecfb',
    borderWidth: 1,
    borderColor: '#d6c2ee',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  missingNoticeTitle: {
    color: '#5f3d9f',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  missingNoticeText: {
    color: '#4c386e',
    fontSize: 12.5,
    lineHeight: 18,
  },
  label: { marginTop: 5, fontSize: 13, fontWeight: '600', color: '#5f3d9f' },
  input: {
    borderWidth: 1, borderColor: '#ccc', borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, marginTop: 2, backgroundColor: '#fff',
  },
  disabledInput: {
    borderWidth: 1, borderColor: '#ccc', borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 3, fontSize: 16, marginTop: 2,
    backgroundColor: '#eee', color: '#999',
  },
  pickerField: {
    marginBottom: 0,
  },
  pickerInput: {
    borderRadius: 10,
    backgroundColor: '#fff',
    marginTop: 2,
  },
  saveButton: { backgroundColor: '#e7a96a', paddingVertical: 12, borderRadius: 10, marginTop: 10 },
  saveButtonText: { color: '#fff', textAlign: 'center', fontWeight: 'bold', fontSize: 16 },

  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#00000055' },
  modalCard: { backgroundColor: '#fff', padding: 16, borderRadius: 16, width: '90%' },
  modalTitle: { fontSize: 16, fontWeight: '600', marginBottom: 8, color: '#333', textAlign: 'left' },
  modalButtonsRow: { flexDirection: 'row', marginTop: 12, gap: 12 },
  btn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  btnCancel: { backgroundColor: '#5f3d9f', marginRight: 6 },
  btnCancelText: { color: '#fff', fontWeight: '600' },
  btnConfirm: { backgroundColor: '#e7a96a', marginLeft: 6 },
  btnConfirmText: { color: '#fff', fontWeight: '700' },
});
