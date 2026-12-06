// src/hooks/useDebouncedValue.js — Delay a rapidly changing value.
//
// Used by the list pages to avoid firing an OpenSearch-backed request on every
// keystroke. The value only settles after the user pauses typing.
import { useEffect, useState } from "react";

export function useDebouncedValue(value, delay = 300) {
    const [debounced, setDebounced] = useState(value);

    useEffect(() => {
        const timer = setTimeout(() => setDebounced(value), delay);
        return () => clearTimeout(timer);
    }, [value, delay]);

    return debounced;
}

export default useDebouncedValue;
