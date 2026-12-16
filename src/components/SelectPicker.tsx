import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  StyleProp,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';

interface SelectPickerItem {
  label: string;
  value: string | number;
}

interface SelectPickerProps {
  label?: string;
  placeholder?: string;
  selectedValue: string | number;
  onValueChange: (value: string | number, index: number) => void;
  items: SelectPickerItem[];
  containerStyle?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  inputStyle?: StyleProp<ViewStyle>;
}

export default function SelectPicker({
  label,
  placeholder = 'Seçiniz',
  selectedValue,
  onValueChange,
  items,
  containerStyle,
  labelStyle,
  inputStyle,
}: SelectPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const itemsSignature =
    items.length > 0
      ? `${items.length}:${String(items[0].value)}:${String(items[items.length - 1].value)}`
      : '0';

  useEffect(() => {
    setOpen(false);
    setQuery('');
  }, [itemsSignature]);

  const selectedItem = useMemo(
    () => items.find((item) => String(item.value) === String(selectedValue)),
    [items, selectedValue],
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (!q) return items;
    return items.filter((item) => item.label.toLocaleLowerCase('tr-TR').includes(q));
  }, [items, query]);

  if (Platform.OS !== 'ios') {
    return (
      <View style={[styles.wrapper, containerStyle]}>
        {label && <Text style={[styles.label, labelStyle]}>{label}</Text>}
        <View style={[styles.maskWrapper, inputStyle]}>
          <View style={styles.pickerContainer}>
            <Picker
              selectedValue={selectedValue}
              onValueChange={onValueChange}
              mode="dropdown"
              style={styles.picker}
              dropdownIconColor="#5f3d9f"
            >
              <Picker.Item label={placeholder} value="" />
              {items.map((item) => (
                <Picker.Item key={String(item.value)} label={item.label} value={item.value} />
              ))}
            </Picker>
          </View>
        </View>
      </View>
    );
  }

  const trimmedQuery = query.trim();
  const hasSearch = items.length > 12;

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label && <Text style={[styles.label, labelStyle]}>{label}</Text>}
      <Pressable
        onPress={() => {
          setOpen((prev) => {
            if (prev) setQuery('');
            return !prev;
          });
        }}
        style={[styles.iosField, inputStyle]}
      >
        <Text
          style={[styles.iosFieldText, !selectedItem && styles.iosPlaceholderText]}
          numberOfLines={1}
        >
          {selectedItem ? selectedItem.label : placeholder}
        </Text>
        <Text style={styles.iosChevron}>{open ? '▲' : '▾'}</Text>
      </Pressable>

      {open && (
        <View style={styles.iosDropdown}>
          {hasSearch && (
            <TextInput
              placeholder="Ara..."
              placeholderTextColor="#999"
              value={query}
              onChangeText={setQuery}
              style={styles.iosSearchInput}
              autoCorrect={false}
              clearButtonMode="while-editing"
            />
          )}

          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: hasSearch ? 172 : 216 }}
          >
            {!trimmedQuery && (
              <Pressable
                onPress={() => {
                  onValueChange('', 0);
                  setQuery('');
                  setOpen(false);
                }}
                style={[
                  styles.iosOptionRow,
                  String(selectedValue) === '' && styles.iosOptionSelected,
                ]}
              >
                <Text
                  style={[
                    styles.iosOptionText,
                    styles.iosPlaceholderText,
                    String(selectedValue) === '' && styles.iosOptionTextSelected,
                  ]}
                >
                  {placeholder}
                </Text>
                {String(selectedValue) === '' && <Text style={styles.iosCheckmark}>✓</Text>}
              </Pressable>
            )}

            {filteredItems.map((item, idx) => {
              const isSelected = String(item.value) === String(selectedValue);
              return (
                <Pressable
                  key={String(item.value)}
                  onPress={() => {
                    onValueChange(item.value, idx + 1);
                    setQuery('');
                    setOpen(false);
                  }}
                  style={[styles.iosOptionRow, isSelected && styles.iosOptionSelected]}
                >
                  <Text style={[styles.iosOptionText, isSelected && styles.iosOptionTextSelected]}>
                    {item.label}
                  </Text>
                  {isSelected && <Text style={styles.iosCheckmark}>✓</Text>}
                </Pressable>
              );
            })}

            {trimmedQuery.length > 0 && filteredItems.length === 0 && (
              <View style={styles.iosEmptyRow}>
                <Text style={styles.iosEmptyText}>Sonuç bulunamadı</Text>
              </View>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 12,
  },
  label: {
    fontSize: 14,
    marginBottom: 4,
    color: '#333',
  },
  maskWrapper: {
    height: 40, // dışarıdan görünen yükseklik
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  pickerContainer: {
    height: 80, // picker'ın gerçek çalışacağı alan (Android'de böyle gerekiyor)
    justifyContent: 'center',
  },
  picker: {
    fontSize: 13,
    color: '#000',
  },
  iosField: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iosFieldText: {
    flex: 1,
    fontSize: 14,
    color: '#222',
    marginRight: 8,
  },
  iosPlaceholderText: {
    color: '#888',
  },
  iosChevron: {
    fontSize: 12,
    color: '#5f3d9f',
  },
  iosDropdown: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#d9cbe8',
    borderRadius: 10,
    backgroundColor: '#fff',
    maxHeight: 220,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  iosSearchInput: {
    borderBottomWidth: 1,
    borderBottomColor: '#eee6f6',
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#222',
    backgroundColor: '#faf7fd',
  },
  iosOptionRow: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f1ebf7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iosOptionSelected: {
    backgroundColor: '#f2eaf8',
  },
  iosOptionText: {
    flex: 1,
    fontSize: 14,
    color: '#222',
  },
  iosOptionTextSelected: {
    color: '#5f3d9f',
    fontWeight: '600',
  },
  iosCheckmark: {
    fontSize: 14,
    color: '#5f3d9f',
    fontWeight: '700',
    marginLeft: 8,
  },
  iosEmptyRow: {
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  iosEmptyText: {
    fontSize: 13,
    color: '#888',
  },
});
