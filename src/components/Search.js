import { Search as Magnify, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
export default function Search({ choose }) {
  const [q, setQ] = useState(""),
    [results, setResults] = useState([]),
    [message, setMessage] = useState(""),
    [index, setIndex] = useState(-1);
  const abort = useRef(),
    input = useRef();
  useEffect(() => () => abort.current?.abort(), []);
  function clear() {
    abort.current?.abort();
    setMessage("");
    setResults([]);
    setIndex(-1);
  }
  function pick(place) {
    clear();
    setQ(place.name);
    choose(place);
    input.current.focus();
  }
  async function submit(e) {
    e.preventDefault();
    if (results[index]) return pick(results[index]);
    clear();
    setMessage("Searching…");
    const controller = new AbortController();
    abort.current = controller;
    try {
      const response = await fetch(
        "/api/search?" + new URLSearchParams({ q }),
        { signal: controller.signal },
      );
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw Error(data.error);
      setResults(data);
      setMessage(
        data.length
          ? ""
          : "No matches. Try a city and state, ZIP or full street address.",
      );
      if (data.length) setIndex(0);
    } catch (error) {
      if (!controller.signal.aborted)
        setMessage(error.message || "Search unavailable.");
    }
  }
  return (
    <form
      className="search"
      role="search"
      onSubmit={submit}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) clear();
      }}
    >
      <button aria-label="Search" className="icon">
        <Magnify />
      </button>
      <input
        ref={input}
        role="combobox"
        autoComplete="off"
        aria-expanded={!!results.length}
        aria-controls="places"
        aria-activedescendant={index >= 0 ? "place" + index : undefined}
        aria-label="Search US addresses, cities, states or ZIP codes"
        placeholder="City, state, ZIP or address"
        required
        minLength={2}
        maxLength={150}
        value={q}
        onChange={(e) => {
          clear();
          setQ(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            clear();
          }
          if (results.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            setIndex(
              (index + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
                results.length,
            );
          }
        }}
      />
      {q && (
        <button
          type="button"
          aria-label="Clear search"
          className="icon"
          onClick={() => {
            clear();
            setQ("");
            input.current.focus();
          }}
        >
          <X />
        </button>
      )}
      <div className="choices" hidden={!message && !results.length}>
        <div role="status">{message}</div>
        <div id="places" role="listbox" aria-label="Places">
          {results.map((p, i) => (
            <div
              key={i}
              role="option"
              id={"place" + i}
              aria-selected={i === index}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(p)}
            >
              {p.name}
            </div>
          ))}
        </div>
      </div>
    </form>
  );
}
