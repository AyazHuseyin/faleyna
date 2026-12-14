import React, { useState } from 'react';
import {
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

const D3_CELESTIAL_BSD_LICENSE = `Copyright (c) 2015, Olaf Frohn
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`;

type SkySourcesModalProps = {
  visible: boolean;
  onClose: () => void;
};

export default function SkySourcesModal({ visible, onClose }: SkySourcesModalProps) {
  const [bsdExpanded, setBsdExpanded] = useState(false);

  const openUrl = (url: string) => {
    Linking.openURL(url).catch(() => {});
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Gökyüzü Veri Kaynakları ve Lisanslar</Text>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={styles.item}>
              <Text style={styles.itemTitle}>HYG Yıldız Kataloğu (v4.0)</Text>
              <Text style={styles.itemNote}>
                Yazar: David Nash · Lisans: CC BY-SA 4.0 (mobil gökyüzü görünümü için parlak yıldız alt kümesi derlenmiştir).
              </Text>
              <View style={styles.linkRow}>
                <TouchableOpacity onPress={() => openUrl('https://github.com/astronexus/HYG-Database')}>
                  <Text style={styles.linkText}>HYG Veritabanı</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => openUrl('https://creativecommons.org/licenses/by-sa/4.0/')}>
                  <Text style={styles.linkText}>CC BY-SA 4.0 Lisansı</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.item}>
              <Text style={styles.itemTitle}>Takımyıldız Çizimleri (d3-celestial)</Text>
              <Text style={styles.itemNote}>Yazar: Olaf Frohn · Lisans: BSD 3-Clause</Text>
              <TouchableOpacity onPress={() => setBsdExpanded(v => !v)}>
                <Text style={styles.linkText}>
                  {bsdExpanded ? 'BSD-3 lisans metnini gizle' : 'BSD-3 lisans metnini görüntüle'}
                </Text>
              </TouchableOpacity>
              {bsdExpanded && (
                <View style={styles.licenseBox}>
                  <Text style={styles.licenseText}>{D3_CELESTIAL_BSD_LICENSE}</Text>
                </View>
              )}
            </View>

            <View style={styles.item}>
              <Text style={styles.itemTitle}>Kuyruklu Yıldız ve Efemeris Verileri</Text>
              <Text style={styles.itemNote}>Kaynak: NASA/JPL Horizons & CosineKitty Astronomy Engine (MIT)</Text>
              <TouchableOpacity onPress={() => openUrl('https://ssd.jpl.nasa.gov/horizons/')}>
                <Text style={styles.linkText}>NASA/JPL Horizons</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.item}>
              <Text style={styles.itemTitle}>Gezegen ve Yıldız Açıklamaları</Text>
              <Text style={styles.itemNote}>Kaynak: NASA Science Solar System Exploration</Text>
              <TouchableOpacity onPress={() => openUrl('https://science.nasa.gov/solar-system/planets/')}>
                <Text style={styles.linkText}>NASA Science</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>

          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeBtnText}>Kapat</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(12, 8, 28, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    backgroundColor: '#fdf8f3',
    borderRadius: 20,
    padding: 20,
    maxHeight: '82%',
    borderWidth: 1,
    borderColor: '#E7DBFA',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#5f3d9f',
    marginBottom: 12,
    textAlign: 'center',
  },
  scroll: { maxHeight: 420 },
  scrollContent: { gap: 12, paddingBottom: 6 },
  item: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#EAE1F8',
    gap: 5,
  },
  itemTitle: { fontSize: 13.5, fontWeight: '700', color: '#382654' },
  itemNote: { fontSize: 12, color: '#5d5070', lineHeight: 17 },
  linkRow: { flexDirection: 'row', gap: 14, flexWrap: 'wrap', marginTop: 2 },
  linkText: { fontSize: 12, color: '#5f3d9f', fontWeight: '700', textDecorationLine: 'underline' },
  licenseBox: {
    backgroundColor: '#F6F1FC',
    borderRadius: 8,
    padding: 10,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#E0D3F5',
  },
  licenseText: { fontSize: 10.5, color: '#3b2c52', lineHeight: 15 },
  closeBtn: {
    marginTop: 14,
    backgroundColor: '#5f3d9f',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  closeBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
