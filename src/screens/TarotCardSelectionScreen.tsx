// src/screens/TarotCardSelectionScreen.tsx
import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  Dimensions,
  TextInput,
  ScrollView,
} from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import fortuneService from '../services/fortuneService';
import Modal from 'react-native-modal';
import SweetAlert from '../components/SweetAlert';
import { resolveAvatar } from '../utils/avatarResolver';
import eventBus from '../utils/eventBus';
import { RootStackParamList } from '../types/navigation';
import { KATINA_CARDS } from '../assets/katinaCards';
import { ANGEL_CARDS } from '../assets/angelCards';
import PlayingCard, { playingCardName } from '../components/PlayingCard';

type TarotCardSelectionRouteProp = RouteProp<RootStackParamList, 'TarotCardSelection'>;

const SCREEN_WIDTH = Dimensions.get('window').width;
const SCREEN_HEIGHT = Dimensions.get('window').height;
const NUM_COLUMNS = 4;
const GAP = 6;
const H_PAD = 20; // container horizontal padding
const CARD_WIDTH = (SCREEN_WIDTH - H_PAD * 2 - GAP * (NUM_COLUMNS - 1)) / NUM_COLUMNS;

// Image değişmiyor
const BACK_IMAGE = require('../assets/images/tarot-back.webp');

// Renkler
const KATINA_NAMES: Record<string, string> = {
  gamze: 'Gamze', saadet: 'Saadet', alyans: 'Alyans', kalp: 'Kalp', ay: 'Ay',
  gunes: 'Güneş', yildiz: 'Yıldız', mektup: 'Mektup', anahtar: 'Anahtar', yol: 'Yol',
  kapi: 'Kapı', ayna: 'Ayna', golge: 'Gölge', firtina: 'Fırtına', kugu: 'Kuğu',
  cicek: 'Çiçek', kopru: 'Köprü', muhur: 'Mühür', bedel: 'Bedel', hazine: 'Hazine',
  zaman: 'Zaman', kader: 'Kader', ruya: 'Rüya', vesile: 'Vesile',
};
const katinaName = (id: string) => KATINA_CARDS[id]?.name || KATINA_NAMES[id.split('-').pop() || ''] || id;

const PURPLE = '#5f3d9f';
const PURPLE_BG = 'rgba(95, 61, 159, 0.85)';
const YELLOW = '#e7a96a';

function shuffleCards<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export default function TarotCardSelectionScreen() {
  const route = useRoute<TarotCardSelectionRouteProp>();
  const { advisorId, advisorPrice } = route.params;
  const deckKind: 'tarot' | 'katina' | 'iskambil' | 'angel' =
    (route.name as string) === 'KatinaSelection'
      ? 'katina'
      : (route.name as string) === 'IskambilSelection'
      ? 'iskambil'
      : (route.name as string) === 'AngelSelection'
      ? 'angel'
      : 'tarot';

  const [loading, setLoading] = useState(true);
  const [tarotCards, setTarotCards] = useState<{ id: string; imageUrl: string }[]>([]);
  const [selectedCards, setSelectedCards] = useState<string[]>([]);
  const [katinaCount, setKatinaCount] = useState<1 | 3 | 7>(1);
  const cardCount = deckKind === 'katina' ? katinaCount : 3;
  const [showModal, setShowModal] = useState(false);        // Gönder modalı
  const [previewModal, setPreviewModal] = useState(false);  // Büyük önizleme modalı
  const [comment, setComment] = useState('');
  const [modalLoading, setModalLoading] = useState(false);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');

  // ▼ Reset: ekranı ilk açılış haline döndür
  const resetForm = () => {
    setSelectedCards([]);
    setComment('');
    setShowModal(false);
    setPreviewModal(false);
    // Deste yeniden karılsın
    setTarotCards(prev => shuffleCards(prev));
  };

  useEffect(() => {
    const fetchTarotCards = async () => {
      try {
        if (deckKind === 'tarot') {
          const res = await fortuneService.getTarotCards();
          if (res.success && Array.isArray(res.data)) {
            setTarotCards(shuffleCards(res.data));
          }
        } else {
          const cards = await fortuneService.getDeckCards(deckKind === 'katina' ? 'katina_v2' : deckKind);
          const frontImg =
            deckKind === 'katina' ? 'katina.png' : deckKind === 'iskambil' ? 'iskambil.png' : 'angel.png';
          setTarotCards(
            shuffleCards(cards.map(c => ({ id: c.code, imageUrl: frontImg })))
          );
        }
      } catch (e) {
        setAlertMessage('Kartlar yüklenemedi. Bağlantını kontrol edip tekrar dene.');
        setAlertVisible(true);
      } finally {
        setLoading(false);
      }
    };
    fetchTarotCards();
  }, [deckKind]);

  const toggleCard = (id: string) => {
    setSelectedCards(prev =>
      prev.includes(id)
        ? prev.filter(c => c !== id)
        : prev.length < cardCount
        ? [...prev, id]
        : prev
    );
  };

  const randomize = () => {
    const ids = tarotCards.map(c => c.id);
    const chosen = shuffleCards(ids).slice(0, cardCount);
    setSelectedCards(chosen);
  };

  const selectedData = useMemo(
    () => selectedCards.map(id => tarotCards.find(c => c.id === id)).filter((card): card is { id: string; imageUrl: string } => !!card),
    [tarotCards, selectedCards]
  );

  const handleChangeText = (t: string) => setComment(t);

  const submitComment = async () => {
    if (comment.trim().length < 3) {
      setAlertMessage('En az 3 karakter girin.');
      setAlertVisible(true);
      return;
    }
    if (selectedCards.length !== cardCount) {
      setAlertMessage(`Lütfen ${cardCount} kart seçin.`);
      setAlertVisible(true);
      return;
    }
    try {
      setModalLoading(true);
      const cardIdsAsString = selectedCards.map(id => id.toString());
      const res =
        deckKind === 'tarot'
          ? await fortuneService.sendTarotFortune(
              cardIdsAsString,
              comment,
              advisorId.toString(),
              advisorPrice
            )
          : await fortuneService.sendDeckFortune(deckKind, {
              advisorId,
              selectedCards: cardIdsAsString,
              intention: comment,
              expectedAmount: deckKind === 'katina' ? Number(advisorPrice) + (cardCount === 3 ? 10 : cardCount === 7 ? 20 : 0) : undefined,
            });

      setAlertMessage(res.success ? 'İsteğin alındı. Yorumun en erken 5 dakika sonra hazır olacak.' : res.message || 'Hata');
      setAlertVisible(true);

      if (res.success) {
        // ✅ Başarılı gönderimde tam reset
        resetForm();
        eventBus.emit('balanceGuncellendi', undefined);
      }
    } catch (e: any) {
      setAlertMessage(e?.message || 'İstek gönderilemedi. Tekrar deneyin.');
      setAlertVisible(true);
    } finally {
      setModalLoading(false);
    }
  };

  if (loading) return <Loader visible />;

  const deckTitle =
    deckKind === 'katina'
      ? `${cardCount} Katina Kartı Seç`
      : deckKind === 'iskambil'
      ? '3 İskambil Kartı Seç'
      : deckKind === 'angel'
      ? '3 Melek Kartı Seç'
      : '3 Tarot Kartı Seç';

  const deckBackImage =
    deckKind === 'katina'
      ? BACK_IMAGE
      : deckKind === 'iskambil'
      ? require('../assets/images/iskambil-back.jpg')
      : deckKind === 'angel'
      ? require('../assets/images/angel-back.jpg')
      : BACK_IMAGE;

  return (
    <View style={styles.wrapper}>
      <Layout showHeader showFooter>
        <View style={styles.container}>
          <Text style={styles.title}>{deckTitle}</Text>
          {deckKind === 'katina' && (
            <View style={styles.spreadRow}>
              {([1, 3, 7] as const).map(count => (
                <TouchableOpacity key={count} onPress={() => { setKatinaCount(count); setSelectedCards([]); }}
                  style={[styles.spreadOption, katinaCount === count && styles.spreadSelected]}>
                  <Text style={[styles.spreadText, katinaCount === count && styles.spreadSelectedText]}>{count} kart</Text>
                  <Text style={[styles.spreadText, katinaCount === count && styles.spreadSelectedText]}>{Number(advisorPrice) + (count === 3 ? 10 : count === 7 ? 20 : 0)} Ametist</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <FlatList
            data={tarotCards}
            keyExtractor={i => i.id.toString()}
            numColumns={NUM_COLUMNS}
            columnWrapperStyle={{ gap: GAP, marginBottom: GAP }}
            contentContainerStyle={{ paddingHorizontal: H_PAD, paddingBottom: 16 }}
            extraData={selectedCards}
            renderItem={({ item }) => {
              const isSelected = selectedCards.includes(item.id);
              const source = isSelected ? (deckKind === 'katina' ? KATINA_CARDS[item.id]?.image : deckKind === 'angel' ? ANGEL_CARDS[item.id]?.image : resolveAvatar(item.imageUrl)) : deckBackImage;
              const order = isSelected ? selectedCards.indexOf(item.id) + 1 : undefined;

              return (
                <TouchableOpacity
                  style={[styles.card, { width: CARD_WIDTH, height: CARD_WIDTH * 1.5 }, isSelected && styles.selectedCard]}
                  onPress={() => toggleCard(item.id)}
                  activeOpacity={0.88}
                >
                  {deckKind === 'iskambil' && isSelected ? (
                    <PlayingCard id={item.id} />
                  ) : (
                    <Image
                      key={isSelected ? `front-${item.id}` : `back-${item.id}`}
                      source={source as any}
                      defaultSource={deckBackImage}
                      style={[styles.image, (deckKind === 'katina' || deckKind === 'angel') && isSelected && styles.katinaImage, deckKind === 'angel' && isSelected && styles.angelImage]}
                    />
                  )}
                  {(deckKind === 'katina' || deckKind === 'angel') && isSelected && (
                    <View style={styles.katinaLabel}><Text style={styles.katinaLabelText} numberOfLines={2}>{deckKind === 'angel' ? ANGEL_CARDS[item.id]?.name : katinaName(item.id)}</Text></View>
                  )}
                  {order && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{order}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            }}
          />

          <View style={styles.buttons}>
            <TouchableOpacity style={styles.btn} onPress={randomize} activeOpacity={0.88}>
              <Text style={styles.btnTextSmall}>Rastgele Seç</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.btn, selectedCards.length === 0 && styles.disabledBtn]}
              disabled={selectedCards.length === 0}
              onPress={() => setPreviewModal(true)}
              activeOpacity={0.88}
            >
              <Text style={styles.btnTextSmall}>Önizle</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.btn, selectedCards.length !== cardCount && styles.disabledBtn]}
              disabled={selectedCards.length !== cardCount}
              onPress={() => setShowModal(true)}
              activeOpacity={0.88}
            >
              <Text style={styles.btnTextSmall}>Gönder</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Layout>

      {/* Gönder modalı */}
      <Modal isVisible={showModal} onBackdropPress={() => setShowModal(false)}>
        <View style={styles.modal}>
          <Text style={styles.modalTitle}>Seçilen Kartlar</Text>
          {deckKind === 'katina' && <Text style={styles.modalCardName}>{cardCount} kart • {Number(advisorPrice) + (cardCount === 3 ? 10 : cardCount === 7 ? 20 : 0)} Ametist</Text>}
          <ScrollView horizontal contentContainerStyle={styles.selectedRow} showsHorizontalScrollIndicator={false}>
            {selectedData.map(c => (
              <View key={c.id} style={styles.modalCard}>
                {deckKind === 'iskambil' ? (
                  <View style={styles.modalImage}><PlayingCard id={c.id} compact /></View>
                ) : (
                  <Image source={(deckKind === 'katina' ? KATINA_CARDS[c.id]?.image : deckKind === 'angel' ? ANGEL_CARDS[c.id]?.image : resolveAvatar(c.imageUrl)) as any} style={[styles.modalImage, (deckKind === 'katina' || deckKind === 'angel') && styles.katinaImageFit]} />
                )}
                {deckKind === 'katina' && <Text style={styles.modalCardName}>{katinaName(c.id)}</Text>}
                {deckKind === 'angel' && <Text style={styles.modalCardName}>{ANGEL_CARDS[c.id]?.name}</Text>}
                {deckKind === 'iskambil' && <Text style={styles.modalCardName}>{playingCardName(c.id)}</Text>}
              </View>
            ))}
          </ScrollView>
          <TextInput
            style={styles.input}
            value={comment}
            onChangeText={handleChangeText}
            placeholder="Niyetinizi yazın..."
            multiline
            keyboardType="default"
            autoCorrect
            autoCapitalize="sentences"
          />
          <TouchableOpacity
            style={[styles.modalBtn, modalLoading && styles.disabledBtn]}
            onPress={submitComment}
            disabled={modalLoading}
            activeOpacity={0.88}
          >
            <Text style={styles.btnText}>{modalLoading ? 'Gönderiliyor...' : 'Yorumla'}</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Büyük önizleme modalı */}
      <Modal isVisible={previewModal} onBackdropPress={() => setPreviewModal(false)}>
        <View style={styles.previewModal}>
          <Text style={styles.modalTitle}>Seçilen Kartlar (Büyük)</Text>
          {selectedData.length > 0 ? (
            <FlatList
              data={selectedData}
              keyExtractor={c => c.id.toString()}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingVertical: 8 }}
              renderItem={({ item }) => (
                <View>
                  {deckKind === 'iskambil' ? (
                    <View style={styles.previewImage}><PlayingCard id={item.id} /></View>
                  ) : (
                    <Image source={(deckKind === 'katina' ? KATINA_CARDS[item.id]?.image : deckKind === 'angel' ? ANGEL_CARDS[item.id]?.image : resolveAvatar(item.imageUrl)) as any} style={[styles.previewImage, (deckKind === 'katina' || deckKind === 'angel') && styles.katinaImageFit]} />
                  )}
                  {deckKind === 'katina' && <Text style={styles.modalCardName}>{katinaName(item.id)}</Text>}
                  {deckKind === 'angel' && <Text style={styles.modalCardName}>{ANGEL_CARDS[item.id]?.name}</Text>}
                  {deckKind === 'iskambil' && <Text style={styles.modalCardName}>{playingCardName(item.id)}</Text>}
                </View>
              )}
            />
          ) : (
            <Text style={styles.emptyText}>Henüz kart seçmediniz.</Text>
          )}
          <TouchableOpacity
            style={[styles.modalBtn, { marginTop: 12 }]}
            onPress={() => setPreviewModal(false)}
            activeOpacity={0.88}
          >
            <Text style={styles.btnText}>Kapat</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      <SweetAlert visible={alertVisible} message={alertMessage} onClose={() => setAlertVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1 },
  container: { flex: 1, paddingVertical: 16 },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: PURPLE,
    marginBottom: 10,
    backgroundColor: '#FAEFE6',
    padding: 10,
    textAlign: 'center',
    borderRadius: 8,
    elevation: 1,
    marginHorizontal: H_PAD,
  },
  card: {
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: PURPLE_BG,
  },
  selectedCard: {
    borderWidth: 2,
    borderColor: YELLOW,
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
    backgroundColor: 'transparent',
  },
  katinaImage: { resizeMode: 'contain', backgroundColor: '#30183c' },
  angelImage: { backgroundColor: '#f7eef4' },
  katinaImageFit: { resizeMode: 'contain' },
  spreadRow: { flexDirection: 'row', marginHorizontal: H_PAD, gap: 8, marginBottom: 12 },
  spreadOption: { flex: 1, backgroundColor: '#FAEFE6', borderColor: '#D8C8F2', borderWidth: 1, borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  spreadSelected: { backgroundColor: PURPLE, borderColor: PURPLE },
  spreadText: { color: PURPLE, fontSize: 12, fontWeight: '700' },
  spreadSelectedText: { color: '#fff' },
  katinaLabel: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(39, 16, 60, 0.88)', padding: 3 },
  katinaLabelText: { color: '#fff', textAlign: 'center', fontSize: 11, fontWeight: '700' },
  modalCard: { alignItems: 'center', flexShrink: 1 },
  modalCardName: { color: PURPLE, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: PURPLE,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },

  // 3 buton
  buttons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingHorizontal: H_PAD,
  },
  btn: {
    flex: 1,
    backgroundColor: YELLOW,
    paddingVertical: 10,
    borderRadius: 8,
    marginHorizontal: 4,
    alignItems: 'center',
  },
  disabledBtn: { backgroundColor: '#999' },
  btnText: { color: '#fff', fontWeight: 'bold' },
  btnTextSmall: { color: '#fff', fontWeight: 'bold', fontSize: 13 },

  // Gönder modalı
  modal: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
    textAlign: 'center',
    color: PURPLE,
  },
  selectedRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 4,
    marginBottom: 12,
  },
  modalImage: { width: 60, height: 90, borderRadius: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 10,
    minHeight: 70,
    marginBottom: 12,
  },
  modalBtn: {
    backgroundColor: YELLOW,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },

  // Büyük önizleme
  previewModal: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 16,
    maxHeight: SCREEN_HEIGHT * 0.8,
  },
  previewImage: {
    width: SCREEN_WIDTH * 0.7,
    height: SCREEN_WIDTH * 0.7 * 1.5,
    borderRadius: 10,
    marginHorizontal: 10,
    resizeMode: 'contain',
  },
  emptyText: {
    textAlign: 'center',
    color: '#666',
    paddingVertical: 20,
  },
});
