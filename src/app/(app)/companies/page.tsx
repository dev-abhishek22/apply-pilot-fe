"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  companyApi,
  connectionApi,
  searchApi,
  type Paginated,
  type PlatformConnection,
  type TargetCompany,
} from "@/lib/api";
import { Icon } from "@/components/icons";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  Modal,
  Pagination,
  Toast,
} from "@/components/ui";

const MAX_SELECTED_COMPANIES = 500;
const MAX_VISIBLE_SELECTION_CHIPS = 30;
const MAX_KEYWORDS = 20;
const MAX_QUERIES_PER_PLATFORM = 60;
const MAX_TOTAL_QUERY_VISITS = 180;
const platforms = [
  "linkedin",
  "naukri",
  "hirist",
  "wellfound",
  "indeed",
  "glassdoor",
  "instahyre",
  "cutshort",
];

function platformLabel(platform: string) {
  if (platform === "linkedin") return "LinkedIn";
  if (platform === "naukri") return "Naukri";
  if (platform === "wellfound") return "Wellfound";
  if (platform === "glassdoor") return "Glassdoor";
  if (platform === "instahyre") return "Instahyre";
  if (platform === "cutshort") return "Cutshort";
  if (platform === "hirist") return "Hirist";
  if (platform === "indeed") return "Indeed";
  return platform;
}

export default function CompanySearchPage() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const requestSequence = useRef(0);
  const connectionRequestSequence = useRef(0);
  const knownConnectedPlatforms = useRef<string[]>([]);
  const platformSelectionInitialized = useRef(false);
  const [catalog, setCatalog] = useState<Paginated<TargetCompany>>({
    items: [], total: 0, page: 1, page_size: 25, pages: 0,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [pendingQuery, setPendingQuery] = useState("");
  const [query, setQuery] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<Map<string, TargetCompany>>(new Map());
  const [addOpen, setAddOpen] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [selectionBusy, setSelectionBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" } | null>(null);

  const [keywords, setKeywords] = useState("SDE 1, Backend Engineer, Full Stack Engineer");
  const [preferredKeywords, setPreferredKeywords] = useState("Node.js, TypeScript, JavaScript, Python, NestJS, Express.js");
  const [excludedKeywords, setExcludedKeywords] = useState("Java");
  const [location, setLocation] = useState("India");
  const [connectedPlatforms, setConnectedPlatforms] = useState<string[]>([]);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [connectionsLoading, setConnectionsLoading] = useState(true);
  const [connectionsError, setConnectionsError] = useState("");
  const [remote, setRemote] = useState(true);
  const [maxAgeDays, setMaxAgeDays] = useState(30);
  const [maxResults, setMaxResults] = useState(100);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState("");

  const load = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setLoadError("");
    try {
      const result = await companyApi.list({ page, pageSize, query });
      if (sequence === requestSequence.current) setCatalog(result);
    } catch (reason) {
      if (sequence === requestSequence.current) {
        setLoadError(reason instanceof Error ? reason.message : "Could not load the company catalog.");
      }
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [page, pageSize, query]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const loadConnections = useCallback(async () => {
    const sequence = ++connectionRequestSequence.current;
    setConnectionsLoading(true);
    setConnectionsError("");
    try {
      const payload = await connectionApi.list();
      if (sequence !== connectionRequestSequence.current) return;
      const rows: PlatformConnection[] = Array.isArray(payload) ? payload : payload.items;
      const connected = new Set(rows.filter((item) => item.status === "connected").map((item) => item.platform.toLowerCase()));
      const available = platforms.filter((platform) => connected.has(platform));
      setConnectedPlatforms(available);
      setSelectedPlatforms((current) => {
        const hadAllKnownSelected = !platformSelectionInitialized.current || knownConnectedPlatforms.current.every((platform) => current.includes(platform));
        const retained = current.filter((platform) => available.includes(platform));
        return hadAllKnownSelected ? available : retained;
      });
      knownConnectedPlatforms.current = available;
      platformSelectionInitialized.current = true;
    } catch (reason) {
      if (sequence !== connectionRequestSequence.current) return;
      setConnectedPlatforms([]);
      setSelectedPlatforms([]);
      setConnectionsError(reason instanceof Error ? reason.message : "Could not check platform connections.");
      knownConnectedPlatforms.current = [];
      platformSelectionInitialized.current = true;
    } finally {
      if (sequence === connectionRequestSequence.current) setConnectionsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConnections();
    window.addEventListener("focus", loadConnections);
    return () => {
      connectionRequestSequence.current += 1;
      window.removeEventListener("focus", loadConnections);
    };
  }, [loadConnections]);

  const selectedCompanies = useMemo(() => Array.from(selected.values()), [selected]);
  const selectedIds = useMemo(() => new Set(selected.keys()), [selected]);
  const allVisibleSelected = catalog.items.length > 0 && catalog.items.every((company) => selectedIds.has(String(company.id)));
  const bulkSelectionLimited = catalog.total > MAX_SELECTED_COMPANIES;
  const parsedKeywords = useMemo(() => {
    const unique = new Map<string, string>();
    for (const item of keywords.split(",")) {
      const clean = item.trim().replace(/\s+/g, " ");
      if (clean) unique.set(clean.toLocaleLowerCase(), clean);
    }
    return Array.from(unique.values());
  }, [keywords]);
  const combinationsPerPlatform = selectedCompanies.length * parsedKeywords.length;
  const totalQueryVisits = combinationsPerPlatform * selectedPlatforms.length;
  const broadFilterMode = selectedCompanies.length > 20 || combinationsPerPlatform > MAX_QUERIES_PER_PLATFORM || totalQueryVisits > MAX_TOTAL_QUERY_VISITS;
  const effectiveQueryVisits = broadFilterMode ? parsedKeywords.length * selectedPlatforms.length : totalQueryVisits;
  const queryLimitError = useMemo(() => {
    if (parsedKeywords.length > MAX_KEYWORDS) {
      return `Use no more than ${MAX_KEYWORDS} comma-separated roles or keywords. You currently have ${parsedKeywords.length}.`;
    }
    return "";
  }, [parsedKeywords.length]);

  function toggleCompany(company: TargetCompany) {
    if (selectionBusy) return;
    const key = String(company.id);
    if (!selected.has(key) && selected.size >= MAX_SELECTED_COMPANIES) {
      setToast({ message: `Choose up to ${MAX_SELECTED_COMPANIES} companies per search.`, tone: "error" });
      return;
    }
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(key)) {
        next.delete(key);
        return next;
      }
      next.set(key, company);
      return next;
    });
  }

  function selectVisible() {
    if (selectionBusy) return;
    const next = new Map(selected);
    if (allVisibleSelected) {
      catalog.items.forEach((company) => next.delete(String(company.id)));
      setSelected(next);
      return;
    }
    for (const company of catalog.items) {
      if (next.size >= MAX_SELECTED_COMPANIES) break;
      next.set(String(company.id), company);
    }
    setSelected(next);
    if (catalog.items.some((company) => !next.has(String(company.id)))) {
      setToast({ message: `The first ${MAX_SELECTED_COMPANIES} selected companies were kept.`, tone: "error" });
    }
  }

  async function selectAllMatching() {
    if (selectionBusy) return;
    setSelectionBusy(true);
    try {
      const companies = await companyApi.listAll({ query, limit: MAX_SELECTED_COMPANIES });
      setSelected(new Map(companies.map((company) => [String(company.id), company])));
      const selectedCount = companies.length;
      setToast({
        message: catalog.total > selectedCount
          ? `Selected the first ${selectedCount} of ${catalog.total} ${query ? "matching " : ""}companies.`
          : query
            ? `All ${selectedCount} matching companies selected.`
            : `All ${selectedCount} catalog companies selected.`,
        tone: "success",
      });
    } catch (reason) {
      setToast({ message: reason instanceof Error ? reason.message : "Could not select the company catalog.", tone: "error" });
    } finally {
      setSelectionBusy(false);
    }
  }

  function searchCatalog(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setQuery(pendingQuery.trim());
  }

  async function addCompany(event: FormEvent) {
    event.preventDefault();
    const name = companyName.trim();
    if (!name) return;
    setActionBusy(true);
    setActionError("");
    try {
      const company = await companyApi.create(name);
      if (selected.size < MAX_SELECTED_COMPANIES) {
        setSelected((current) => new Map(current).set(String(company.id), company));
      }
      setCompanyName("");
      setAddOpen(false);
      setQuery("");
      setPendingQuery("");
      setPage(1);
      setRefreshKey((value) => value + 1);
      setToast({ message: `${company.name} added to your company list.`, tone: "success" });
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not add this company.");
    } finally {
      setActionBusy(false);
    }
  }

  async function removeCompany(company: TargetCompany) {
    setActionBusy(true);
    try {
      await companyApi.remove(company.id);
      setSelected((current) => {
        const next = new Map(current);
        next.delete(String(company.id));
        return next;
      });
      setRefreshKey((value) => value + 1);
      setToast({ message: `${company.name} removed.`, tone: "success" });
    } catch (reason) {
      setToast({ message: reason instanceof Error ? reason.message : "Could not remove this company.", tone: "error" });
    } finally {
      setActionBusy(false);
    }
  }

  async function importCsv(file: File) {
    setActionBusy(true);
    try {
      const result = await companyApi.importCsv(file);
      setQuery("");
      setPendingQuery("");
      setPage(1);
      setRefreshKey((value) => value + 1);
      setToast({
        message: `${result.imported_count} companies imported; ${result.skipped_count} duplicates or invalid rows skipped.`,
        tone: "success",
      });
    } catch (reason) {
      setToast({ message: reason instanceof Error ? reason.message : "Could not import this CSV.", tone: "error" });
    } finally {
      setActionBusy(false);
    }
  }

  async function startSearch(event: FormEvent) {
    event.preventDefault();
    if (selectionBusy) return;
    setSearchError("");
    if (!selectedCompanies.length) {
      setSearchError("Select at least one company from the catalog.");
      return;
    }
    if (!parsedKeywords.length) {
      setSearchError("Add at least one role or keyword.");
      return;
    }
    if (!selectedPlatforms.length) {
      setSearchError("Select at least one platform.");
      return;
    }
    if (queryLimitError) {
      setSearchError(queryLimitError);
      return;
    }
    setSearchBusy(true);
    try {
      const run = await searchApi.create({
        keywords: parsedKeywords,
        preferred_keywords: preferredKeywords.split(",").map((item) => item.trim()).filter(Boolean),
        excluded_keywords: excludedKeywords.split(",").map((item) => item.trim()).filter(Boolean),
        company_ids: selectedCompanies.map((company) => company.id),
        company_search_mode: broadFilterMode ? "broad_filter" : "targeted",
        location: location.trim() || "India",
        platforms: selectedPlatforms,
        remote,
        max_age_days: maxAgeDays,
        max_results: maxResults,
      });
      router.push(`/searches/${run.id}?from=companies`);
    } catch (reason) {
      setSearchError(reason instanceof Error ? reason.message : "Could not start the company search.");
      setSearchBusy(false);
    }
  }

  return <main className="page-shell">
    <header className="page-header">
      <div>
        <p className="eyebrow">TARGETED DISCOVERY</p>
        <h1>Search the companies<br/><span>you care about.</span></h1>
        <p className="page-lead">Choose companies and platforms. ApplyPilot keeps only listings from those companies, then scores every role against your saved profile.</p>
      </div>
      <div className="header-actions">
        <input
          ref={fileInput}
          className="visually-hidden"
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) importCsv(file);
            event.target.value = "";
          }}
        />
        <Button variant="secondary" loading={actionBusy} onClick={() => fileInput.current?.click()}><Icon name="upload"/>Import CSV</Button>
        <Button onClick={() => { setActionError(""); setAddOpen(true); }}><Icon name="plus"/>Add company</Button>
      </div>
    </header>

    <Card className="company-search-note">
      <span><Icon name="spark"/></span>
      <div><strong>Company scope first, profile fit second</strong><p>Unrelated companies are discarded. Matching jobs still flow into Recommended, Needs review, or Manual based on your experience, skills, location preferences, and the available apply path.</p></div>
    </Card>

    <div className="company-search-layout">
      <section className="company-catalog-column" aria-label="Company catalog">
        <Card className="selected-company-card">
          <div className="selected-company-heading">
            <div><p className="eyebrow">SEARCH SCOPE</p><h2>{selectedCompanies.length} compan{selectedCompanies.length === 1 ? "y" : "ies"} selected</h2></div>
            {selectedCompanies.length > 0 && <Button size="sm" variant="ghost" disabled={selectionBusy} onClick={() => setSelected(new Map())}>Clear all</Button>}
          </div>
          {selectedCompanies.length ? <div className="selected-company-chips">{selectedCompanies.slice(0, MAX_VISIBLE_SELECTION_CHIPS).map((company) => <button key={company.id} type="button" onClick={() => toggleCompany(company)} title={`Remove ${company.name}`}><span>{company.name}</span><Icon name="close"/></button>)}{selectedCompanies.length > MAX_VISIBLE_SELECTION_CHIPS && <span className="selected-company-overflow">+{selectedCompanies.length - MAX_VISIBLE_SELECTION_CHIPS} more selected</span>}</div> : <p className="selected-company-empty">Select companies below. Your selection stays intact while you search and move between catalog pages.</p>}
        </Card>

        <Card className="company-catalog-card">
          <div className="company-catalog-toolbar">
            <form className="company-catalog-search" onSubmit={searchCatalog}>
              <Icon name="search"/>
              <input value={pendingQuery} onChange={(event) => setPendingQuery(event.target.value)} placeholder="Find a company" aria-label="Find a company"/>
              {pendingQuery && <button type="button" aria-label="Clear company search" onClick={() => { setPendingQuery(""); setQuery(""); setPage(1); }}><Icon name="close"/></button>}
              <Button size="sm" variant="secondary" type="submit">Search</Button>
            </form>
            <div className="company-catalog-actions"><Button size="sm" variant="ghost" onClick={selectVisible} disabled={selectionBusy || !catalog.items.length}>{allVisibleSelected ? "Unselect page" : "Select page"}</Button><Button size="sm" variant="secondary" loading={selectionBusy} onClick={selectAllMatching} disabled={!catalog.total}>{bulkSelectionLimited ? `Select first ${MAX_SELECTED_COMPANIES}` : query ? `Select all ${catalog.total} results` : `Select all ${catalog.total}`}</Button></div>
          </div>
          <div className="company-catalog-meta"><span>{query ? `Results for “${query}”` : "Your company catalog"}</span><strong>{catalog.total} companies</strong></div>
          {loading ? <LoadingState label="Loading companies"/> : loadError ? <ErrorState message={loadError} retry={load}/> : catalog.items.length ? <div className="company-catalog-list">{catalog.items.map((company) => {
            const isSelected = selectedIds.has(String(company.id));
            return <div className={`company-catalog-row${isSelected ? " selected" : ""}`} key={company.id}>
              <label className="company-select-control">
                <input type="checkbox" checked={isSelected} disabled={selectionBusy} onChange={() => toggleCompany(company)}/>
                <span><Icon name="check"/></span>
              </label>
              <span className="company-monogram">{company.name.slice(0, 1).toUpperCase()}</span>
              <button className="company-name-button" type="button" disabled={selectionBusy} onClick={() => toggleCompany(company)}><strong>{company.name}</strong><small>{isSelected ? "Included in this search" : "Click to include"}</small></button>
              <Badge tone={company.source === "custom" ? "accent" : "neutral"}>{company.source === "custom" ? "Custom" : "Catalog"}</Badge>
              {company.source === "custom" ? <button className="icon-button subtle danger-hover" type="button" disabled={actionBusy} onClick={() => removeCompany(company)} aria-label={`Remove ${company.name}`}><Icon name="trash"/></button> : <span className="company-row-spacer"/>}
            </div>;
          })}</div> : <EmptyState icon="search" title="No companies found" copy="Try another name, add a company, or import a CSV with a Company Name column." action={<Button size="sm" onClick={() => setAddOpen(true)}><Icon name="plus"/>Add company</Button>}/>} 
        </Card>
        {!loading && !loadError && <Pagination page={catalog.page} pages={catalog.pages} total={catalog.total} pageSize={catalog.page_size} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} label="companies" pageSizeOptions={[10, 25, 50]}/>} 
        <p className="company-import-hint"><Icon name="file"/>CSV import expects a <strong>Company Name</strong> column. Existing names are skipped safely.</p>
      </section>

      <aside className="company-search-config-column">
        <Card className="company-search-config">
          <div className="card-heading"><div><p className="eyebrow">SEARCH SETTINGS</p><h2>Find matching roles</h2><p>These settings apply only to this targeted run.</p></div><Badge tone={selectedCompanies.length ? "success" : "warning"}>{selectedCompanies.length} selected</Badge></div>
          <form className="company-search-form" onSubmit={startSearch}>
            <Field label="Roles or keywords" hint={`Separate roles with commas. Maximum ${MAX_KEYWORDS}.`}><textarea className="input textarea" rows={3} value={keywords} onChange={(event) => setKeywords(event.target.value)}/></Field>
            <Field label="Preferred technologies" hint="Keep roles when at least one technology appears in the title or description. Leave blank to allow any stack."><textarea className="input textarea" rows={2} value={preferredKeywords} onChange={(event) => setPreferredKeywords(event.target.value)} placeholder="Node.js, TypeScript, Python"/></Field>
            <Field label="Exclude technologies" hint="Drop roles containing any of these technologies. Java does not exclude JavaScript."><textarea className="input textarea" rows={2} value={excludedKeywords} onChange={(event) => setExcludedKeywords(event.target.value)} placeholder="Java, Spring Boot"/></Field>
            <div className="form-grid">
              <Field label="Location"><input className="input" value={location} onChange={(event) => setLocation(event.target.value)}/></Field>
              <Field label="Posted within"><select className="input" value={maxAgeDays} onChange={(event) => setMaxAgeDays(Number(event.target.value))}><option value={1}>24 hours</option><option value={7}>7 days</option><option value={30}>30 days</option><option value={60}>60 days</option></select></Field>
            </div>
            <Field label="Maximum jobs" hint="The best unique matches kept across every selected company."><input className="input" type="number" min={1} max={500} step={1} value={maxResults} onChange={(event) => setMaxResults(Math.min(500, Math.max(1, Number(event.target.value) || 1)))}/></Field>
            <label className="check-line"><input type="checkbox" checked={remote} onChange={(event) => setRemote(event.target.checked)}/>Include remote roles</label>
            <div className="field"><span className="field-label">Connected platforms</span>{connectionsLoading ? <div className="mini-alert"><span className="spinner spinner-small"/>Checking connected platforms…</div> : connectionsError ? <div className="mini-alert"><Icon name="warning"/><span>{connectionsError} <Link href="/connections">Open connections</Link></span></div> : connectedPlatforms.length ? <div className="choice-row company-platform-choices">{connectedPlatforms.map((platform) => <label className={`choice ${selectedPlatforms.includes(platform) ? "selected" : ""}`} key={platform}><input type="checkbox" checked={selectedPlatforms.includes(platform)} onChange={(event) => setSelectedPlatforms((current) => event.target.checked ? [...current, platform] : current.filter((value) => value !== platform))}/><span><Icon name="check"/>{platformLabel(platform)}</span></label>)}</div> : <div className="mini-alert"><Icon name="warning"/><span>No platforms are connected. <Link href="/connections">Connect a platform</Link> before searching.</span></div>}</div>
            <div className="company-query-summary"><Icon name="search"/><div>{broadFilterMode ? <><strong>Broad company filter · {effectiveQueryVisits} portal query visits</strong><p>Each role is searched once per connected platform, then results are kept only when the employer matches one of your {selectedCompanies.length} selected companies. This scales safely to the full catalog, but it is not an exhaustive search of every company.</p></> : <><strong>{combinationsPerPlatform} company-role combinations per platform · {totalQueryVisits} portal query visits</strong><p>{selectedCompanies.length} companies × {parsedKeywords.length} roles × {selectedPlatforms.length} platforms. This focused mode searches every company-role combination.</p></>}</div></div>
            {queryLimitError && <div className="mini-alert"><Icon name="warning"/>{queryLimitError}</div>}
            {searchError && <div className="mini-alert"><Icon name="warning"/>{searchError}</div>}
            <Button size="lg" type="submit" loading={searchBusy} disabled={selectionBusy || connectionsLoading || !selectedCompanies.length || !parsedKeywords.length || !selectedPlatforms.length || Boolean(queryLimitError)}><Icon name="search"/>Start company search</Button>
          </form>
        </Card>
      </aside>
    </div>

    <Modal open={addOpen} title="Add a company" eyebrow="CUSTOM TARGET" onClose={() => setAddOpen(false)} footer={<><Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button><Button type="submit" form="add-company-form" loading={actionBusy} disabled={!companyName.trim()}>Add and select</Button></>}>
      <form id="add-company-form" className="modal-form" onSubmit={addCompany}>
        <p>Add a company that is not already in the catalog. Names are matched safely even when a platform adds terms such as “India”, “Pvt Ltd”, or “Platforms”.</p>
        <Field label="Company name"><input className="input" autoFocus value={companyName} onChange={(event) => setCompanyName(event.target.value)} placeholder="Example Technologies"/></Field>
        {actionError && <div className="mini-alert"><Icon name="warning"/>{actionError}</div>}
      </form>
    </Modal>
    {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)}/>} 
  </main>;
}
