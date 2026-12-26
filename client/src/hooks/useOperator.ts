import { useCallback, useEffect, useState } from "react";

const KEY = "epr-vdm:operador";

export function useOperator() {
  const [operator, setOperatorState] = useState<string>("");

  useEffect(() => {
    try {
      setOperatorState(localStorage.getItem(KEY) ?? "");
    } catch {
      setOperatorState("");
    }
  }, []);

  const setOperator = useCallback((name: string) => {
    const clean = name.trim().slice(0, 80);
    setOperatorState(clean);
    try {
      if (clean) localStorage.setItem(KEY, clean);
      else localStorage.removeItem(KEY);
    } catch {
      // ignore storage failures
    }
  }, []);

  return { operator, setOperator };
}
