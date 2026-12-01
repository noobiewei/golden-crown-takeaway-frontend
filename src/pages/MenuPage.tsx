import { useState, useEffect, useMemo, useRef } from 'react';
import type { ExtrasCatalog, MenuItem } from '../types';
import { useCart } from '../context/CartContext';
import MenuItemCard from '../components/MenuItemCard';
import PopularCarousel from '../components/PopularCarousel';
import Hero from '../components/Hero';
import MenuAssistant from '../components/MenuAssistant';
import CustomiseModal from '../components/CustomiseModal';

// Lower-case and treat hyphens/punctuation as spaces, so "chow-mein",
// "Chow Mein" and "chow mein" all match each other.
function normalise(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Every word typed must appear somewhere in the dish's English or Chinese
// name, description or category — in any order ("mein chicken" works).
function matchesSearch(item: MenuItem, query: string): boolean {
  const words = normalise(query).split(' ').filter(Boolean);
  if (words.length === 0) return false;
  const haystack = normalise(
    [item.name, item.nameZh ?? '', item.description, item.category.name].join(' ')
  );
  const squashed = haystack.replace(/ /g, '');
  return words.every((word) => haystack.includes(word) || squashed.includes(word));
}

export default function MenuPage() {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [popularItems, setPopularItems] = useState<MenuItem[]>([]);
  const [extrasCatalog, setExtrasCatalog] = useState<ExtrasCatalog>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<number>>(new Set());
  const [customiseItem, setCustomiseItem] = useState<MenuItem | null>(null);
  const didInitExpansion = useRef(false);
  const searchBarRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { addToCart, addCustomizedToCart } = useCart();

  useEffect(() => {
    Promise.all([
      fetch('/api/menu').then((r) => {
        if (!r.ok) throw new Error(`Request failed: ${r.status}`);
        return r.json();
      }),
      fetch('/api/menu/popular').then((r) => {
        if (!r.ok) throw new Error(`Request failed: ${r.status}`);
        return r.json();
      }),
      fetch('/api/menu/extras-catalog').then((r) => (r.ok ? r.json() : {})),
    ])
      .then(([menuData, popularData, extrasCatalogData]: [MenuItem[], MenuItem[], ExtrasCatalog]) => {
        setMenuItems(menuData);
        setPopularItems(popularData);
        setExtrasCatalog(extrasCatalogData);
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  const categoriesInOrder = useMemo(
    () =>
      [...new Map(menuItems.map((item) => [item.category.id, item.category])).values()].sort(
        (a, b) => a.displayOrder - b.displayOrder
      ),
    [menuItems]
  );

  // Open the first category by default so the page isn't empty on load,
  // but only once — otherwise this would re-fire and re-open it every time
  // the user collapses everything back down.
  useEffect(() => {
    if (!didInitExpansion.current && categoriesInOrder.length > 0) {
      setExpandedCategories(new Set([categoriesInOrder[0].id]));
      didInitExpansion.current = true;
    }
  }, [categoriesInOrder]);

  function toggleCategory(id: number) {
    setExpandedCategories((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function scrollToCategory(id: number) {
    setExpandedCategories((current) => new Set(current).add(id));
    setTimeout(() => {
      document.getElementById(`category-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  // Publish the pinned search bar's height so jumping to a category lands
  // just below it rather than hidden underneath.
  useEffect(() => {
    const bar = searchBarRef.current;
    if (!bar) return;
    const update = () =>
      document.documentElement.style.setProperty('--search-h', `${bar.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [loading]);

  const trimmedQuery = searchQuery.trim();
  const searchResults = trimmedQuery ? menuItems.filter((item) => matchesSearch(item, trimmedQuery)) : [];

  function handleSearchChange(value: string) {
    // Starting a search hides the intro sections, so jump back to the top
    // where the results begin.
    if (!searchQuery.trim() && value.trim()) window.scrollTo({ top: 0 });
    setSearchQuery(value);
  }

  function clearSearch() {
    setSearchQuery('');
    searchInputRef.current?.focus();
  }

  if (loading) return <p className="text-center text-brand-ink/60 py-20">Loading menu...</p>;
  if (error) return <p className="text-center text-red-600 py-20">Error loading menu: {error}</p>;

  return (
    <div>
      {/* Search + category shortcuts, pinned just under the header while scrolling */}
      <div
        ref={searchBarRef}
        className="sticky z-10 -mx-6 px-6 -mt-10 pt-3 pb-3 mb-6 bg-brand-cream/95 backdrop-blur border-b border-black/5"
        style={{ top: 'var(--header-h, 56px)' }}
      >
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            searchInputRef.current?.blur(); // closes the phone keyboard so results are visible
          }}
          className="relative"
        >
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-ink/40 pointer-events-none" aria-hidden="true">
            🔍
          </span>
          <input
            ref={searchInputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search dishes, e.g. chow mein"
            aria-label="Search the menu"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="w-full rounded-full border border-black/10 bg-white pl-11 pr-12 py-3 text-base shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-gold [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full text-brand-ink/60 hover:bg-black/5 text-lg leading-none"
            >
              ✕
            </button>
          )}
        </form>

      {!trimmedQuery && (
        <nav className="flex gap-2 overflow-x-auto mt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {categoriesInOrder.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => scrollToCategory(category.id)}
              className="shrink-0 px-4 py-1.5 rounded-full text-sm font-medium bg-white border border-black/10 text-brand-ink/70 hover:bg-brand-green hover:text-white hover:border-brand-green transition-colors"
            >
              {category.name}
            </button>
          ))}
        </nav>
      )}
      </div>

      {!trimmedQuery && (
        <>
          <Hero menuAnchorId={categoriesInOrder[0] ? `category-${categoriesInOrder[0].id}` : undefined} />
          <MenuAssistant onAdd={addToCart} extrasCatalog={extrasCatalog} onCustomise={setCustomiseItem} />
        </>
      )}

      <div className="space-y-4 mt-10">
        {trimmedQuery ? (
          <section>
            <h2 className="font-display text-2xl font-bold text-brand-green mb-1">
              Search results for "{trimmedQuery}"
            </h2>
            <div className="w-12 h-1 bg-brand-gold rounded-full mb-6" />
            {searchResults.length === 0 ? (
              <p className="text-brand-ink/60">
                No dishes match your search. Try a shorter word, or{' '}
                <button type="button" onClick={clearSearch} className="text-brand-green font-medium underline">
                  browse the full menu
                </button>
                .
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {searchResults.map((item) => (
                  <MenuItemCard
                    key={item.id}
                    item={item}
                    onAdd={addToCart}
                    extras={extrasCatalog[item.name] ?? []}
                    onCustomise={setCustomiseItem}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            {popularItems.length > 0 && (
              <section className="mb-10">
                <h2 className="font-display text-2xl font-bold text-brand-green mb-1">🔥 Popular Right Now</h2>
                <div className="w-12 h-1 bg-brand-gold rounded-full mb-6" />
                <PopularCarousel
                  items={popularItems}
                  onAdd={addToCart}
                  extrasCatalog={extrasCatalog}
                  onCustomise={setCustomiseItem}
                />
              </section>
            )}

            {categoriesInOrder.map((category) => {
              const items = menuItems.filter((item) => item.category.id === category.id);
              const isExpanded = expandedCategories.has(category.id);

              return (
                <section
                  key={category.id}
                  id={`category-${category.id}`}
                  className="border-b border-black/5 pb-4"
                  style={{ scrollMarginTop: 'calc(var(--header-h, 56px) + var(--search-h, 110px) + 8px)' }}
                >
                  <button
                    type="button"
                    onClick={() => toggleCategory(category.id)}
                    aria-expanded={isExpanded}
                    className="w-full flex items-center justify-between gap-3 py-2 text-left"
                  >
                    <span className="font-display text-2xl font-bold text-brand-green">
                      {category.name}
                      <span className="ml-2 text-sm font-sans font-normal text-brand-ink/40">
                        {items.length} {items.length === 1 ? 'dish' : 'dishes'}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-brand-green text-xl transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    >
                      ▾
                    </span>
                  </button>

                  {isExpanded && (
                    <>
                      <div className="w-12 h-1 bg-brand-gold rounded-full mb-6 mt-1" />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        {items.map((item) => (
                          <MenuItemCard
                            key={item.id}
                            item={item}
                            onAdd={addToCart}
                            extras={extrasCatalog[item.name] ?? []}
                            onCustomise={setCustomiseItem}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </section>
              );
            })}
          </>
        )}
      </div>

      {customiseItem && (
        <CustomiseModal
          item={customiseItem}
          extras={extrasCatalog[customiseItem.name] ?? []}
          onClose={() => setCustomiseItem(null)}
          onConfirm={(quantity, note, selectedExtras) => {
            addCustomizedToCart(customiseItem, quantity, note, selectedExtras);
            setCustomiseItem(null);
          }}
        />
      )}
    </div>
  );
}
