import { useSyncExternalStore } from "react";

const phone = window.matchMedia("(max-width: 720px)");

function subscribe(update: () => void) {
  phone.addEventListener("change", update);
  return () => phone.removeEventListener("change", update);
}

export default function usePhone() {
  return useSyncExternalStore(subscribe, () => phone.matches);
}
