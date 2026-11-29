import { View } from "react-native";
import Svg, { Rect, Path, Circle } from "react-native-svg";
import { T, s } from "./ui";
export function Logo() {
  return (
    <View style={[s.row, { gap: 8 }]}>
      <Svg width={34} height={34} viewBox="0 0 64 64">
        <Rect x="1" y="1" width="62" height="62" rx="16" fill="#A50064" />
        <Path d="m13 23 32-10a4 4 0 0 1 5 3l2 6H14Z" fill="#F28DBE" />
        <Rect x="9" y="23" width="46" height="29" rx="6" fill="#FFF5FA" />
        <Path
          d="M39 28v17m-5-14h9"
          fill="none"
          stroke="#A50064"
          strokeWidth={3.6}
          strokeLinecap="round"
        />
        <Circle
          cx="33.5"
          cy="40"
          r="5.5"
          fill="none"
          stroke="#A50064"
          strokeWidth={3.6}
        />
        <Path
          d="M14 34v-3a3 3 0 0 1 3-3m33 13v3a3 3 0 0 1-3 3"
          fill="none"
          stroke="#D82D8B"
          strokeWidth={2.2}
          strokeLinecap="round"
        />
      </Svg>
      <T weight="heavy" style={{ fontSize: 23, color: "#34152A" }}>
        Modebt
      </T>
    </View>
  );
}
