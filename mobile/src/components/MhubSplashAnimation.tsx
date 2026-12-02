import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { MobilePalette } from '../theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface MhubSplashAnimationProps {
  visible: boolean;
  palette: MobilePalette;
  onComplete: () => void;
}

/**
 * Animation d'ouverture officielle MisainaHUB adaptée pour React Native Expo :
 * 1. Tracé SVG progressif de l'hexagone et du M-Hub (strokeDashoffset -> 0)
 * 2. Révélation par couches (contour -> base -> M-Hub vert -> nœud terracotta + MHUB)
 * 3. Révélation lettre par lettre ("MisainaHUB")
 * 4. Signature DM + barre de progression 2px + bouton Passer
 */
export const MhubSplashAnimation: React.FC<MhubSplashAnimationProps> = ({
  visible,
  palette,
  onComplete,
}) => {
  const [done, setDone] = useState(false);

  const dashProgress = useRef(new Animated.Value(1000)).current;
  const outlineOpacity = useRef(new Animated.Value(1)).current;
  const baseOpacity = useRef(new Animated.Value(0)).current;
  const coreOpacity = useRef(new Animated.Value(0)).current;
  const coreScale = useRef(new Animated.Value(0.92)).current;
  const accentOpacity = useRef(new Animated.Value(0)).current;
  const accentTranslateY = useRef(new Animated.Value(6)).current;
  const captionOpacity = useRef(new Animated.Value(0)).current;
  const progressScaleX = useRef(new Animated.Value(0)).current;
  const overlayOpacity = useRef(new Animated.Value(1)).current;

  const brandChars = Array.from('MisainaHUB');
  const letterAnims = useRef(brandChars.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (!visible) return;
    setDone(false);

    dashProgress.setValue(1000);
    outlineOpacity.setValue(1);
    baseOpacity.setValue(0);
    coreOpacity.setValue(0);
    coreScale.setValue(0.92);
    accentOpacity.setValue(0);
    accentTranslateY.setValue(6);
    captionOpacity.setValue(0);
    progressScaleX.setValue(0);
    overlayOpacity.setValue(1);
    letterAnims.forEach((a) => a.setValue(0));

    Animated.parallel([
      Animated.timing(dashProgress, {
        toValue: 0,
        duration: 1350,
        easing: Easing.bezier(0.25, 0.1, 0.22, 1),
        useNativeDriver: false,
      }),
      Animated.timing(progressScaleX, {
        toValue: 1,
        duration: 2600,
        easing: Easing.bezier(0.22, 0.6, 0.38, 1),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(780),
        Animated.timing(baseOpacity, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(1180),
        Animated.parallel([
          Animated.timing(coreOpacity, { toValue: 1, duration: 500, useNativeDriver: true }),
          Animated.timing(coreScale, { toValue: 1, duration: 500, useNativeDriver: true }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(1560),
        Animated.parallel([
          Animated.timing(accentOpacity, { toValue: 1, duration: 420, useNativeDriver: true }),
          Animated.timing(accentTranslateY, { toValue: 0, duration: 420, useNativeDriver: true }),
          Animated.timing(outlineOpacity, { toValue: 0, duration: 350, useNativeDriver: true }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(1220),
        Animated.stagger(
          65,
          letterAnims.map((anim) =>
            Animated.timing(anim, {
              toValue: 1,
              duration: 340,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            })
          )
        ),
      ]),
      Animated.sequence([
        Animated.delay(1920),
        Animated.timing(captionOpacity, { toValue: 1, duration: 420, useNativeDriver: true }),
      ]),
    ]).start();

    const timer = setTimeout(() => {
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }).start(() => {
        setDone(true);
        onComplete();
      });
    }, 2700);

    return () => clearTimeout(timer);
  }, [visible]);

  if (!visible || done) return null;

  const handleSkip = () => {
    Animated.timing(overlayOpacity, {
      toValue: 0,
      duration: 220,
      useNativeDriver: true,
    }).start(() => {
      setDone(true);
      onComplete();
    });
  };

  return (
    <Animated.View
      style={[
        styles.overlay,
        { backgroundColor: palette.bg, opacity: overlayOpacity },
      ]}
    >
      <View style={styles.center}>
        <View style={styles.svgBox}>
          {/* Layer 1: Stroke Draw Outline */}
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: outlineOpacity }]}>
            <Svg width={128} height={128} viewBox="0 0 128 128">
              <AnimatedPath
                d="M64 8L112 36V92L64 120L16 92V36L64 8Z"
                fill="none"
                stroke={palette.primary}
                strokeWidth={3.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="1000"
                strokeDashoffset={dashProgress}
              />
              <AnimatedPath
                d="M34 88V44L64 68L94 44V88"
                fill="none"
                stroke={palette.primary}
                strokeWidth={3.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="1000"
                strokeDashoffset={dashProgress}
              />
            </Svg>
          </Animated.View>

          {/* Layer 2: Base Hexagon */}
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: baseOpacity }]}>
            <Svg width={128} height={128} viewBox="0 0 128 128">
              <Path
                d="M64 8L112 36V92L64 120L16 92V36L64 8Z"
                fill={palette.card}
                stroke={palette.fg}
                strokeWidth={4}
                strokeLinejoin="round"
              />
            </Svg>
          </Animated.View>

          {/* Layer 3: M-Hub Structural Core */}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { opacity: coreOpacity, transform: [{ scale: coreScale }] },
            ]}
          >
            <Svg width={128} height={128} viewBox="0 0 128 128">
              <Path
                d="M34 88V44L64 68L94 44V88"
                fill="none"
                stroke={palette.fg}
                strokeWidth={8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Path
                d="M34 68H94"
                fill="none"
                stroke={palette.highlight}
                strokeWidth={6}
                strokeLinecap="round"
              />
            </Svg>
          </Animated.View>

          {/* Layer 4: Terracotta Focal Node + MHUB Badge */}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: accentOpacity,
                transform: [{ translateY: accentTranslateY }],
              },
            ]}
          >
            <Svg width={128} height={128} viewBox="0 0 128 128">
              <Circle cx={64} cy={68} r={10} fill={palette.primary} />
              <Rect x={44} y={95} width={40} height={14} rx={4} fill={palette.fg} />
              <SvgText
                x={64}
                y={105}
                textAnchor="middle"
                fontSize={8.5}
                fontWeight="700"
                fill={palette.bg}
              >
                MHUB
              </SvgText>
            </Svg>
          </Animated.View>
        </View>

        {/* Letter-by-letter Wordmark */}
        <View style={styles.wordmarkRow}>
          {brandChars.map((ch, idx) => {
            const anim = letterAnims[idx];
            const translateY = anim.interpolate({
              inputRange: [0, 1],
              outputRange: [12, 0],
            });
            return (
              <Animated.Text
                key={`${ch}-${idx}`}
                style={[
                  styles.wordmarkLetter,
                  {
                    color: idx >= 7 ? palette.primary : palette.fg,
                    opacity: anim,
                    transform: [{ translateY }],
                  },
                ]}
              >
                {ch}
              </Animated.Text>
            );
          })}
        </View>

        {/* Caption + DM Monogram */}
        <Animated.View style={[styles.captionRow, { opacity: captionOpacity }]}>
          <Text style={[styles.captionText, { color: palette.mutedFg }]}>
            Espace Mobile Employé &amp; Sécurité
          </Text>
          <Svg width={20} height={20} viewBox="0 0 64 64">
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
        </Animated.View>

        {/* 2px Progress Line */}
        <View style={[styles.progressTrack, { backgroundColor: palette.border }]}>
          <Animated.View
            style={[
              styles.progressFill,
              {
                backgroundColor: palette.primary,
                transform: [{ scaleX: progressScaleX }],
              },
            ]}
          />
        </View>
      </View>

      <TouchableOpacity onPress={handleSkip} style={styles.skipBtn}>
        <Text style={[styles.skipText, { color: palette.mutedFg }]}>Passer l’intro</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  svgBox: {
    width: 128,
    height: 128,
    marginBottom: 14,
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  wordmarkLetter: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  captionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  captionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  progressTrack: {
    width: 176,
    height: 2,
    marginTop: 18,
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: '100%',
  },
  skipBtn: {
    position: 'absolute',
    bottom: 42,
    right: 24,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  skipText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
