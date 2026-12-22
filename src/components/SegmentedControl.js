import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { fontSize } from '../theme';
import { activeOpacity, segButton, segButtonSelected, segText, segTextSelected, segTrack } from '../design/qf-presets';

// Generic toggle -- currently only Writing's Substack | Blog | Newsletter,
// but written for any small number of options (equal-width pills). Styled with the seg* presets from
// src/design/qf-presets.js (translucent track + hairline, gold selected,
// dark bold selected text); behaviour is unchanged. An option may carry a
// `sublabel`, shown smaller on a second line to save width.
export default function SegmentedControl({ options, value, onChange }) {
  return (
    <View style={styles.track}>
      {options.map((option) => {
        const active = option.key === value;
        return (
          <TouchableOpacity
            key={option.key}
            style={[styles.pill, active && styles.pillActive]}
            onPress={() => onChange(option.key)}
            activeOpacity={activeOpacity}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{option.label}</Text>
            {option.sublabel ? (
              <Text style={[styles.label, active && styles.labelActive, styles.sublabel]}>{option.sublabel}</Text>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // marginBottom / marginHorizontal are this screen's layout, not part of the preset.
  track: {
    ...segTrack,
    marginTop: 0,
    marginBottom: 14,
    marginHorizontal: 20,
  },
  pill: segButton,
  pillActive: segButtonSelected,
  label: segText,
  labelActive: segTextSelected,
  sublabel: { fontSize: fontSize.xs - 2 },
});
