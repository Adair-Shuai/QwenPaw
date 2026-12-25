import { getHost } from "./runtime";

// The host owns the renderer. A second React runtime breaks hooks and contexts.
const React = getHost().React;
export default React;
export const {
  Fragment,
  Suspense,
  createElement,
  forwardRef,
  lazy,
  useCallback,
  useEffect,
  useId,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} = React;
