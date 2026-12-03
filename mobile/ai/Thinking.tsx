import { useEffect, useMemo, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Platform,
  View,
} from "react-native";
import { T } from "../components/ui";
import { useLedger } from "../lib/state";
import {
  DOTS_MS,
  LONG_WAIT_MS,
  ownerCallName,
  thinkingWords,
  wordDelay,
} from "../lib/thinking-text";

// Hình Moni (MoMo, nền trong suốt, có sẵn ngôi sao) — dùng với sự đồng ý của người dùng cho bản dự thi MoMo.
const MONI = require("../assets/ai/moni.png");

const AVATAR = 44;
const native = Platform.OS !== "web";
/** 3 chấm: hồng đậm → nhạt. */
const DOT_COLORS = ["#D63384", "#E07AAE", "#EDB3CF"];
/** Các chỗ ngôi sao ✦ nhảy tới quanh avatar. */
const SPARKLE_SPOTS = [
  { top: -3, right: -5 },
  { bottom: -3, left: 14 },
  { top: 16, left: -7 },
  { bottom: 2, right: -6 },
] as const;

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => live && setReduce(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduce,
    );
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/** Giai đoạn chờ: 3 chấm → câu chờ → câu chờ lâu. */
function usePhase() {
  const [phase, setPhase] = useState<"dots" | "wait" | "long">("dots");
  useEffect(() => {
    const a = setTimeout(() => setPhase("wait"), DOTS_MS);
    const b = setTimeout(() => setPhase("long"), LONG_WAIT_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);
  return phase;
}

/** "Đang suy nghĩ" kiểu Moni: avatar tròn + ✦ lấp lánh + 3 chấm, rồi dòng chữ gõ dần. */
export function Thinking() {
  const reduce = useReduceMotion();
  const phase = usePhase();
  const { data } = useLedger();
  const owner = ownerCallName(data?.shop.bankAccountName);
  const words = useMemo(
    () => thinkingWords(owner, phase === "long"),
    [owner, phase],
  );
  return (
    <View
      testID="ai-thinking"
      accessibilityRole="progressbar"
      accessibilityLabel="Trợ lý đang xem sổ"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        minHeight: AVATAR + 8,
      }}
    >
      <Avatar reduce={reduce} />
      {phase === "dots" ? (
        <Dots reduce={reduce} />
      ) : (
        <Typed key={phase} words={words} reduce={reduce} />
      )}
    </View>
  );
}

function Avatar({ reduce }: { reduce: boolean }) {
  const [bob] = useState(() => new Animated.Value(0));
  const [twinkle] = useState(() => new Animated.Value(1));
  const [spot, setSpot] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: 1,
          duration: 520,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: native,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: 520,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: native,
        }),
      ]),
    );
    loop.start();
    // Ngôi sao: tắt dần, đổi chỗ, sáng lại.
    let i = 0;
    const timer = setInterval(() => {
      Animated.timing(twinkle, {
        toValue: 0,
        duration: 160,
        useNativeDriver: native,
      }).start(() => {
        i = (i + 1) % SPARKLE_SPOTS.length;
        setSpot(i);
        Animated.timing(twinkle, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.back(2)),
          useNativeDriver: native,
        }).start();
      });
    }, 700);
    return () => {
      loop.stop();
      clearInterval(timer);
    };
  }, [reduce, bob, twinkle]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: AVATAR,
        height: AVATAR,
        transform: [
          {
            translateY: bob.interpolate({
              inputRange: [0, 1],
              outputRange: [0, -3],
            }),
          },
          {
            rotate: bob.interpolate({
              inputRange: [0, 1],
              outputRange: ["-4deg", "4deg"],
            }),
          },
        ],
      }}
    >
      <Image
        testID="ai-thinking-avatar"
        source={MONI}
        style={{ width: AVATAR, height: AVATAR }}
        resizeMode="contain"
      />
      <Animated.Text
        testID="ai-thinking-sparkle"
        style={[
          {
            position: "absolute",
            fontSize: 13,
            lineHeight: 14,
            color: "#C2188B",
            opacity: twinkle,
            transform: [
              {
                scale: twinkle.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.4, 1],
                }),
              },
            ],
          },
          SPARKLE_SPOTS[spot],
        ]}
      >
        ✦
      </Animated.Text>
    </Animated.View>
  );
}

function Dots({ reduce }: { reduce: boolean }) {
  const [values] = useState(() => DOT_COLORS.map(() => new Animated.Value(0)));
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.stagger(
        150,
        values.map((v) =>
          Animated.sequence([
            Animated.timing(v, {
              toValue: 1,
              duration: 260,
              easing: Easing.out(Easing.quad),
              useNativeDriver: native,
            }),
            Animated.timing(v, {
              toValue: 0,
              duration: 260,
              easing: Easing.in(Easing.quad),
              useNativeDriver: native,
            }),
            Animated.delay(300),
          ]),
        ),
      ),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, values]);
  return (
    <View
      testID="ai-thinking-dots"
      style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 24 }}
    >
      {values.map((v, i) => (
        <Animated.View
          key={i}
          style={{
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: DOT_COLORS[i],
            transform: [
              {
                translateY: v.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -5],
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}

function Typed({
  words,
  reduce,
}: {
  words: ReturnType<typeof thinkingWords>;
  reduce: boolean;
}) {
  const [shown, setShown] = useState(reduce ? words.length : 1);
  useEffect(() => {
    if (reduce) return;
    const timers = words
      .slice(1)
      .map((_, k) =>
        setTimeout(() => setShown(k + 2), wordDelay(k + 1, words.length)),
      );
    return () => timers.forEach(clearTimeout);
  }, [reduce, words]);
  return (
    <T
      testID="ai-thinking-text"
      style={{ flex: 1, fontSize: 17, lineHeight: 24, color: "#444444" }}
    >
      {words.slice(0, reduce ? words.length : shown).map((w, i) => (
        <T
          key={i}
          weight={w.bold ? "bold" : "regular"}
          style={{ fontSize: 17, lineHeight: 24, color: "#444444" }}
        >
          {i ? " " : ""}
          {w.text}
        </T>
      ))}
    </T>
  );
}
