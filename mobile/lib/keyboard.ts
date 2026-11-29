import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

// Shell uses custom tabs, so navigator tabBarHideOnKeyboard cannot manage them.
export function observeKeyboard(change: (visible: boolean) => void) {
  change(Keyboard.isVisible());
  const show = Keyboard.addListener(
    Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
    () => change(true),
  );
  const hide = Keyboard.addListener(
    Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
    () => change(false),
  );
  return () => { show.remove(); hide.remove(); };
}
export function useKeyboardVisible() {
  const [visible, setVisible] = useState(() => Keyboard.isVisible());
  useEffect(() => observeKeyboard(setVisible), []);
  return visible;
}
