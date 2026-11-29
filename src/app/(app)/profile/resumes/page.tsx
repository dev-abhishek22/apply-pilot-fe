"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  resumeApi,
  type Resume,
  type ResumeProfileImportPreview,
  type ResumeProfileImportSelection,
} from "@/lib/api";
import { formatBytes, formatDate, titleCase } from "@/lib/format";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, Modal, Pagination, Toast } from "@/components/ui";

const emptySelection: ResumeProfileImportSelection = {
  basic_fields: [],
  skill_names: [],
  work_experience_indexes: [],
  education_indexes: [],
  certification_indexes: [],
};

function hasValue(value: unknown) {
  return value !== undefined && value !== null && value !== "";
}

function fieldLabel(value: string) {
  return value.split("_").map((part) => part ? part[0].toUpperCase() + part.slice(1) : part).join(" ");
}

function validWorkExperience(item: ResumeProfileImportPreview["work_experiences"][number]) {
  return Boolean(item.company?.trim() && item.title?.trim());
}

function validEducation(item: ResumeProfileImportPreview["educations"][number]) {
  return Boolean(item.institution?.trim() && item.degree?.trim());
}

export default function ResumesPage() {
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [remove, setRemove] = useState<Resume | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [pages, setPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [importResume, setImportResume] = useState<Resume | null>(null);
  const [preview, setPreview] = useState<ResumeProfileImportPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [selection, setSelection] = useState<ResumeProfileImportSelection>(emptySelection);
  const [importing, setImporting] = useState(false);
  const [importComplete, setImportComplete] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await resumeApi.list({ page, pageSize });
      if (result.pages > 0 && page > result.pages) { setPage(result.pages); return; }
      setItems(result.items); setPages(result.pages); setTotal(result.total);
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load resumes."); }
    finally { setLoading(false); }
  }, [page, pageSize]);
  useEffect(() => { load(); }, [load]);

  async function openImport(item: Resume) {
    setImportResume(item);
    setPreview(null);
    setPreviewError("");
    setImportComplete(false);
    setSelection(emptySelection);
    setPreviewLoading(true);
    try {
      const next = await resumeApi.previewProfileImport(item.id);
      setPreview(next);
      setSelection({
        basic_fields: Object.entries(next.basics).filter(([, value]) => hasValue(value)).map(([key]) => key),
        skill_names: next.skills.filter((skill) => skill.experience_months > 0).map((skill) => skill.name),
        work_experience_indexes: next.work_experiences.flatMap((item, index) => validWorkExperience(item) ? [index] : []),
        education_indexes: next.educations.flatMap((item, index) => validEducation(item) ? [index] : []),
        certification_indexes: next.certifications.flatMap((item, index) => item.name?.trim() ? [index] : []),
      });
    } catch (reason) {
      setPreviewError(reason instanceof Error ? reason.message : "Could not parse this resume.");
    } finally {
      setPreviewLoading(false);
    }
  }

  function closeImport() {
    if (importing) return;
    setImportResume(null);
    setPreview(null);
    setPreviewError("");
    setImportComplete(false);
    setSelection(emptySelection);
  }

  function toggleSelection(key: keyof ResumeProfileImportSelection, value: string | number) {
    setSelection((current) => {
      const values = current[key] as Array<string | number>;
      const next = values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
      return { ...current, [key]: next } as ResumeProfileImportSelection;
    });
  }

  function selectGroup(key: keyof ResumeProfileImportSelection, values: Array<string | number>, checked: boolean) {
    setSelection((current) => ({ ...current, [key]: checked ? values : [] }) as ResumeProfileImportSelection);
  }

  async function applyImport() {
    if (!importResume || !preview) return;
    setImporting(true); setPreviewError("");
    try {
      const basicOverrides = Object.fromEntries(
        selection.basic_fields.flatMap((key) => {
          const value = preview.basics[key as keyof typeof preview.basics];
          return hasValue(value) ? [[key, value]] : [];
        }),
      );
      const skillOverrides = Object.fromEntries(
        preview.skills.filter((skill) => selection.skill_names.includes(skill.name)).map((skill) => [skill.name, skill]),
      );
      const workOverrides = Object.fromEntries(
        selection.work_experience_indexes.map((index) => [index, preview.work_experiences[index]]),
      );
      const educationOverrides = Object.fromEntries(
        selection.education_indexes.map((index) => [index, preview.educations[index]]),
      );
      const certificationOverrides = Object.fromEntries(
        selection.certification_indexes.map((index) => [index, preview.certifications[index]]),
      );
      await resumeApi.applyProfileImport(importResume.id, {
        ...selection,
        basic_overrides: basicOverrides,
        skill_overrides: skillOverrides,
        work_experience_overrides: workOverrides,
        education_overrides: educationOverrides,
        certification_overrides: certificationOverrides,
      });
      setImportComplete(true);
      setToast("Selected resume details were added to your profile");
    } catch (reason) {
      setPreviewError(reason instanceof Error ? reason.message : "Could not import the selected details.");
    } finally {
      setImporting(false);
    }
  }

  async function upload(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return setError("Resume files must be smaller than 10 MB.");
    setBusy(true); setError("");
    const form = new FormData(); form.append("file", file);
    try {
      const uploaded = await resumeApi.upload(form);
      setToast("Resume uploaded — review the extracted profile details");
      if (page === 1) await load(); else setPage(1);
      await openImport(uploaded);
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Upload failed."); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }

  async function activate(item: Resume) {
    setBusy(true); setError("");
    try { await resumeApi.activate(item.id); setToast(`${item.original_filename} is now active`); if (page === 1) await load(); else setPage(1); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not activate this resume."); }
    finally { setBusy(false); }
  }

  async function confirmRemove() {
    if (!remove) return;
    setBusy(true);
    try { await resumeApi.remove(remove.id); setRemove(null); setToast("Resume deleted"); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete this resume."); }
    finally { setBusy(false); }
  }

  const selectionCount = selection.basic_fields.length + selection.skill_names.length
    + selection.work_experience_indexes.length + selection.education_indexes.length
    + selection.certification_indexes.length;

  return <main className="page-shell">
    <header className="page-header"><div><p className="eyebrow">PROFILE · RESUMES</p><h1>Your resume library.</h1><p className="page-lead">Upload a PDF, review what was extracted, and choose exactly what should be added to your profile.</p></div><Button onClick={() => input.current?.click()} loading={busy}><Icon name="upload"/>Upload & parse PDF</Button><input ref={input} hidden type="file" accept="application/pdf,.pdf" onChange={(event) => upload(event.target.files)}/></header>
    {error && <ErrorState message={error} retry={load}/>} 
    <Card className="resume-guidance"><span className="guidance-mark"><Icon name="spark"/></span><div><strong>Review-first resume import</strong><p>Parsing runs locally. Nothing changes in your profile until you select the extracted details and confirm the import.</p></div><Badge tone="success"><span className="health-dot"/>Local parsing</Badge></Card>
    {loading ? <LoadingState label="Loading resume versions"/> : items.length ? <section className="resume-grid">{items.map((item, index) => <Card className={`resume-card ${item.is_active ? "active" : ""}`} key={item.id}>
      <div className="resume-preview"><span>PDF</span><Icon name="file"/>{item.is_active && <Badge tone="accent">Active</Badge>}</div>
      <div className="resume-copy"><div><h2>{item.original_filename}</h2><p>Version {(item as Resume & { version?: number }).version ?? Math.max(1, total - (page - 1) * pageSize - index)} · {formatBytes(item.size_bytes ?? item.file_size)} · {formatDate(item.created_at ?? item.uploaded_at)}</p></div><Badge tone={item.parse_status === "ready" || item.parse_status === "parsed" ? "success" : item.parse_status === "failed" ? "danger" : "warning"}>{item.parse_status === "ready" || item.parse_status === "parsed" ? "Parsed" : item.parse_status}</Badge></div>
      <div className="resume-actions"><a className="button button-secondary button-sm" href={resumeApi.downloadUrl(item.id)} target="_blank" rel="noreferrer"><Icon name="external"/>Open</a><Button size="sm" variant="secondary" onClick={() => openImport(item)} disabled={busy}><Icon name="spark"/>Import profile</Button>{!item.is_active && <Button size="sm" variant="ghost" onClick={() => activate(item)} disabled={busy}>Set active</Button>}<button className="icon-button subtle danger-hover" onClick={() => setRemove(item)} disabled={item.is_active || busy} aria-label="Delete resume" title={item.is_active ? "Activate another resume before deleting" : "Delete resume"}><Icon name="trash"/></button></div>
    </Card>)}</section> : <Card><EmptyState icon="file" title="Upload your first resume" copy="PDF files up to 10 MB are stored locally, parsed, and shown for review before profile import." action={<Button onClick={() => input.current?.click()}><Icon name="upload"/>Choose PDF</Button>}/></Card>}
    {!loading && total > 0 && <Pagination
      page={page} pages={pages} total={total} pageSize={pageSize} label="resume versions"
      pageSizeOptions={[6, 12, 24, 50]} onPageChange={setPage}
      onPageSizeChange={(next) => { setPageSize(next); setPage(1); }}
    />}
    <Modal open={Boolean(remove)} onClose={() => setRemove(null)} eyebrow="DELETE VERSION" title="Remove this resume?" footer={<><Button variant="ghost" onClick={() => setRemove(null)}>Cancel</Button><Button variant="danger" loading={busy} onClick={confirmRemove}>Delete permanently</Button></>}><p>This removes <strong>{remove?.original_filename}</strong> from the local file store. Existing application audit records remain intact.</p></Modal>
    <Modal
      open={Boolean(importResume)}
      onClose={closeImport}
      eyebrow={importComplete ? "IMPORT COMPLETE" : "RESUME · PROFILE IMPORT"}
      title={importComplete ? "Profile details added" : "Review extracted details"}
      footer={importComplete
        ? <><Button variant="ghost" onClick={closeImport}>Done</Button><Link className="button button-primary" href="/profile">Review profile <Icon name="arrow"/></Link></>
        : <><Button variant="ghost" onClick={closeImport} disabled={importing}>Cancel</Button><Button loading={importing} disabled={!preview || selectionCount === 0 || previewLoading} onClick={applyImport}><Icon name="check"/>Import {selectionCount} selected</Button></>}
    >
      {previewLoading && <LoadingState label="Reading and parsing your resume"/>}
      {previewError && <ErrorState message={previewError} retry={importResume ? () => openImport(importResume) : undefined}/>}
      {importComplete ? <div className="resume-import-complete"><span><Icon name="check"/></span><h3>Your selections were merged safely.</h3><p>Existing profile details were preserved. Open your profile to verify wording, dates, and skill experience before using them in applications.</p></div> : preview && <ResumeImportReview preview={preview} onChange={setPreview} selection={selection} toggle={toggleSelection} selectGroup={selectGroup}/>}
    </Modal>
    {toast && <Toast message={toast} onClose={() => setToast("")}/>} 
  </main>;
}

function ResumeImportReview({ preview, onChange, selection, toggle, selectGroup }: {
  preview: ResumeProfileImportPreview;
  onChange: (preview: ResumeProfileImportPreview) => void;
  selection: ResumeProfileImportSelection;
  toggle: (key: keyof ResumeProfileImportSelection, value: string | number) => void;
  selectGroup: (key: keyof ResumeProfileImportSelection, values: Array<string | number>, checked: boolean) => void;
}) {
  const basics = Object.entries(preview.basics).filter(([, value]) => hasValue(value));
  const contact = [preview.contact.name, preview.contact.email, preview.contact.phone, ...preview.contact.links].filter(Boolean) as string[];
  const selectableWork = preview.work_experiences.flatMap((item, index) => validWorkExperience(item) ? [index] : []);
  const selectableEducation = preview.educations.flatMap((item, index) => validEducation(item) ? [index] : []);
  const selectableCertifications = preview.certifications.flatMap((item, index) => item.name?.trim() ? [index] : []);
  const sections = [basics.length, preview.skills.length, preview.work_experiences.length, preview.educations.length, preview.certifications.length].filter(Boolean).length;
  function updateBasic(key: string, value: string | number) {
    onChange({ ...preview, basics: { ...preview.basics, [key]: value } });
  }
  function updateSkill(index: number, patch: Partial<ResumeProfileImportPreview["skills"][number]>) {
    onChange({ ...preview, skills: preview.skills.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
  }
  function updateWork(index: number, patch: Partial<ResumeProfileImportPreview["work_experiences"][number]>) {
    onChange({ ...preview, work_experiences: preview.work_experiences.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
  }

  return <div className="resume-import-review">
    <div className="resume-import-source"><span><Icon name="file"/></span><div><strong>{preview.original_filename}</strong><p>{sections} populated section{sections === 1 ? "" : "s"} found · select only details you trust</p></div><Badge tone="success">Parsed</Badge></div>
    {contact.length > 0 && <div className="resume-contact-preview"><div><span>Detected identity</span><strong>{preview.contact.name || preview.contact.email}</strong></div><p>{contact.join(" · ")}</p><small>Name, email and links are preview-only because account identity is managed separately.</small></div>}
    {preview.warnings.length > 0 && <div className="resume-import-warnings"><Icon name="warning"/><div><strong>Review parser notes</strong><ul>{preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div></div>}
    {basics.length > 0 && <ImportSection title="Profile basics" count={basics.length} checked={selection.basic_fields.length === basics.length} onCheck={(checked) => selectGroup("basic_fields", basics.map(([key]) => key), checked)}>
      {basics.map(([key, value]) => <BasicImportEditor key={key} field={key} value={value} checked={selection.basic_fields.includes(key)} onToggle={() => toggle("basic_fields", key)} onChange={(next) => updateBasic(key, next)}/>)}
    </ImportSection>}
    {preview.skills.length > 0 && <ImportSection title="Skills" count={preview.skills.length} checked={selection.skill_names.length === preview.skills.length} onCheck={(checked) => selectGroup("skill_names", preview.skills.map((skill) => skill.name), checked)}>
      <div className="resume-import-skill-grid">{preview.skills.map((skill, index) => <div className={`resume-import-skill ${selection.skill_names.includes(skill.name) ? "selected" : ""}`} key={skill.name}>
        <label className="resume-import-skill-select"><input type="checkbox" checked={selection.skill_names.includes(skill.name)} onChange={() => toggle("skill_names", skill.name)}/><span><Icon name="check"/>{skill.name}</span></label>
        <div className="resume-import-skill-controls"><label><span>Experience {skill.experience_months === 0 && <em>not stated</em>}</span><input type="number" min="0" placeholder="Months" value={skill.experience_months || ""} onChange={(event) => updateSkill(index, { experience_months: event.target.value ? Number(event.target.value) : 0 })}/></label><label><span>Level</span><select value={skill.proficiency} onChange={(event) => updateSkill(index, { proficiency: event.target.value as typeof skill.proficiency })}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option><option value="expert">Expert</option></select></label></div>
      </div>)}</div>
    </ImportSection>}
    {preview.work_experiences.length > 0 && <ImportSection title="Work history" count={preview.work_experiences.length} checked={selectableWork.length > 0 && selection.work_experience_indexes.length === selectableWork.length} onCheck={(checked) => selectGroup("work_experience_indexes", selectableWork, checked)}>
      {preview.work_experiences.map((item, index) => {
        const valid = validWorkExperience(item);
        return <div className={`resume-import-work ${selection.work_experience_indexes.includes(index) ? "selected" : ""}`} key={`${index}-${item.company}`}>
          <header><label className={valid ? "" : "disabled"}><input type="checkbox" checked={selection.work_experience_indexes.includes(index)} disabled={!valid} onChange={() => toggle("work_experience_indexes", index)}/><span><Icon name="check"/></span><strong>{valid ? "Include this role" : "Add company and role to include"}</strong></label><small>{item.employment_type ? titleCase(item.employment_type) : "Work experience"}</small></header>
          <div className="resume-import-editor-grid">
            <label><span>Company</span><input value={item.company} onChange={(event) => updateWork(index, { company: event.target.value })}/></label>
            <label><span>Role title</span><input value={item.title} onChange={(event) => updateWork(index, { title: event.target.value })} placeholder="Required — not guessed"/></label>
            <label><span>Location</span><input value={item.location ?? ""} onChange={(event) => updateWork(index, { location: event.target.value })}/></label>
            <label><span>Start</span><input type="month" value={item.start_date?.slice(0, 7) ?? ""} onChange={(event) => updateWork(index, { start_date: event.target.value ? `${event.target.value}-01` : "" })}/></label>
            <label><span>End</span><input type="month" disabled={item.is_current} value={item.end_date?.slice(0, 7) ?? ""} onChange={(event) => updateWork(index, { end_date: event.target.value ? `${event.target.value}-01` : null })}/></label>
            <label className="resume-import-current"><input type="checkbox" checked={Boolean(item.is_current)} onChange={(event) => updateWork(index, { is_current: event.target.checked, end_date: event.target.checked ? null : item.end_date })}/>Current role</label>
          </div>
          {!valid && <p className="resume-import-inline-warning">The parser did not infer a missing title. Enter the real role title, then select this entry.</p>}
        </div>;
      })}
    </ImportSection>}
    {preview.educations.length > 0 && <ImportSection title="Education" count={preview.educations.length} checked={selectableEducation.length > 0 && selection.education_indexes.length === selectableEducation.length} onCheck={(checked) => selectGroup("education_indexes", selectableEducation, checked)}>
      {preview.educations.map((item, index) => {
        const valid = validEducation(item);
        return <ImportRow key={`${item.institution}-${item.degree}-${index}`} checked={selection.education_indexes.includes(index)} disabled={!valid} onChange={() => toggle("education_indexes", index)} title={item.degree && item.institution ? `${item.degree} · ${item.institution}` : item.institution || item.degree || "Incomplete education entry"} copy={valid ? [item.field_of_study, item.start_year, item.end_year, item.grade].filter(Boolean).join(" · ") : "Missing institution or degree — add this manually in Profile"}/>;
      })}
    </ImportSection>}
    {preview.certifications.length > 0 && <ImportSection title="Certifications" count={preview.certifications.length} checked={selectableCertifications.length > 0 && selection.certification_indexes.length === selectableCertifications.length} onCheck={(checked) => selectGroup("certification_indexes", selectableCertifications, checked)}>
      {preview.certifications.map((item, index) => <ImportRow key={`${item.name}-${index}`} checked={selection.certification_indexes.includes(index)} disabled={!item.name?.trim()} onChange={() => toggle("certification_indexes", index)} title={item.name || "Incomplete certification"} copy={item.name?.trim() ? [item.issuer, item.issued_date].filter(Boolean).join(" · ") : "Missing certification name — add this manually in Profile"}/>)}
    </ImportSection>}
    {sections === 0 && <EmptyState icon="file" title="No supported profile details found" copy="The PDF text was read, but no reliable skills, work history, education, certifications, or basic profile fields were detected."/>}
    <div className="resume-import-safety"><Icon name="warning"/><p><strong>Import merges; it does not delete.</strong> Existing items are kept and duplicates are merged. The parser never invents missing job titles or dates. <Link href="/profile">Add or correct anything uncertain in Profile.</Link></p></div>
  </div>;
}

function BasicImportEditor({ field, value, checked, onToggle, onChange }: {
  field: string;
  value: unknown;
  checked: boolean;
  onToggle: () => void;
  onChange: (value: string | number) => void;
}) {
  const numeric = field === "total_experience_months";
  const displayValue = numeric ? Number(value ?? 0) : String(value ?? "");
  return <div className={`resume-import-basic ${checked ? "selected" : ""}`}>
    <label className="resume-import-basic-select"><input type="checkbox" checked={checked} onChange={onToggle}/><span><Icon name="check"/></span><strong>{fieldLabel(field)}</strong></label>
    {field === "summary"
      ? <textarea rows={3} value={displayValue} onChange={(event) => onChange(event.target.value)}/>
      : <input type={numeric ? "number" : "text"} min={numeric ? 0 : undefined} value={displayValue} onChange={(event) => onChange(numeric ? Number(event.target.value) : event.target.value)}/>}
  </div>;
}

function ImportSection({ title, count, checked, onCheck, children }: { title: string; count: number; checked: boolean; onCheck: (checked: boolean) => void; children: React.ReactNode }) {
  return <section className="resume-import-section"><header><div><strong>{title}</strong><small>{count} detected</small></div><label><input type="checkbox" checked={checked} onChange={(event) => onCheck(event.target.checked)}/>Select all</label></header><div>{children}</div></section>;
}

function ImportRow({ checked, disabled = false, onChange, title, copy }: { checked: boolean; disabled?: boolean; onChange: () => void; title: string; copy: string }) {
  return <label className={`resume-import-row ${checked ? "selected" : ""} ${disabled ? "disabled" : ""}`}><input type="checkbox" checked={checked} disabled={disabled} onChange={onChange}/><span><Icon name="check"/></span><div><strong>{title}</strong><small>{copy || "Detected from resume"}</small></div></label>;
}
