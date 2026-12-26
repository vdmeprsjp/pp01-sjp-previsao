import { createContext, useContext, type ReactNode } from "react";
import { useOperator } from "@/hooks/useOperator";

interface OperatorContextValue {
  operator: string;
  setOperator: (name: string) => void;
}

const OperatorContext = createContext<OperatorContextValue>({ operator: "", setOperator: () => undefined });

export function OperatorProvider({ children }: { children: ReactNode }) {
  const value = useOperator();
  return <OperatorContext.Provider value={value}>{children}</OperatorContext.Provider>;
}

export function useOperatorContext() {
  return useContext(OperatorContext);
}
