import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { MobilePalette } from '../theme';

export const MhubLogoMark: React.FC<{
  size?: number;
  showText?: boolean;
  palette: MobilePalette;
}> = ({ size = 30, showText = true, palette }) => {
  return (
    <View style={styles.row}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Path
          d="M32 4L56 18V46L32 60L8 46V18L32 4Z"
          fill={palette.card}
          stroke={palette.fg}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        <Path
          d="M17 44V22L32 34L47 22V44"
          fill="none"
          stroke={palette.fg}
          strokeWidth={4.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M17 34H47"
          fill="none"
          stroke={palette.highlight}
          strokeWidth={3.2}
          strokeLinecap="round"
        />
        <Circle cx={32} cy={34} r={5} fill={palette.primary} />
      </Svg>
      {showText && (
        <Text style={[styles.brandText, { color: palette.fg }]}>
          Misaina<Text style={{ color: palette.primary }}>HUB</Text>
        </Text>
      )}
    </View>
  );
};

export const DevMisainaMark: React.FC<{ size?: number; palette: MobilePalette }> = ({
  size = 24,
  palette,
}) => (
  <Svg width={size} height={size} viewBox="0 0 64 64">
    <Rect x={4} y={4} width={56} height={56} rx={14} fill={palette.fg} />
    <Path
      d="M16 20H24C30.5 20 34 24.5 34 32C34 39.5 30.5 44 24 44H16V20Z"
      fill="none"
      stroke={palette.bg}
      strokeWidth={3.6}
      strokeLinejoin="round"
    />
    <Path
      d="M36 44V22L43 32L50 22V44"
      fill="none"
      stroke={palette.primary}
      strokeWidth={3.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandText: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
});
