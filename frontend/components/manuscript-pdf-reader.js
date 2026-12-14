"use client";

import { useEffect, useId, useRef, useState } from "react";

export default function ManuscriptPdfReader({ paper }) {
  const versions = paper.versions || [];
  const latestVersion = versions[versions.length - 1] || null;
  const [selectedVersion, setSelectedVersion] = useState(latestVersion?.number ?? null);
  const [open, setOpen] = useState(false);
  const dialogRef = useRef(null);
  const triggerRef = useRef(null);
  const versionSelectId = useId();
  const dialogTitleId = useId();
  const activeVersion = versions.find((version) => version.number === selectedVersion) || latestVersion;
  const versionQuery = activeVersion ? `&version=${activeVersion.number}` : "";
  const previewUrl = `/api/papers/${paper.id}/download?inline=1${versionQuery}`;
  const downloadUrl = `/api/papers/${paper.id}/download${activeVersion ? `?version=${activeVersion.number}` : ""}`;

  useEffect(() => {
    setSelectedVersion(latestVersion?.number ?? null);
  }, [paper.id, latestVersion?.number]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  function closeReader() {
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        className="admin-secondary-button manuscript-reader-trigger"
        onClick={() => setOpen(true)}
        ref={triggerRef}
        type="button"
      >
        Read manuscript
      </button>
      <dialog
        aria-labelledby={dialogTitleId}
        className="manuscript-reader-dialog"
        onClose={() => {
          setOpen(false);
          triggerRef.current?.focus();
        }}
        ref={dialogRef}
      >
        <div className="manuscript-reader-panel">
          <header className="manuscript-reader-header">
            <div>
              <p className="admin-eyebrow">Manuscript reader</p>
              <h2 id={dialogTitleId}>{paper.title}</h2>
            </div>
            <button
              aria-label="Close manuscript reader"
              className="admin-icon-button manuscript-reader-close"
              onClick={closeReader}
              type="button"
            >
              ×
            </button>
          </header>
          <div className="manuscript-reader-toolbar">
            {versions.length > 1 ? (
              <label htmlFor={versionSelectId}>
                Read version
                <select
                  id={versionSelectId}
                  onChange={(event) => setSelectedVersion(Number(event.target.value))}
                  value={activeVersion?.number ?? ""}
                >
                  {versions.map((version) => (
                    <option key={version.number} value={version.number}>
                      Version {version.number}{version.number === latestVersion?.number ? " · Latest" : ""}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span>{activeVersion ? `Reading version ${activeVersion.number}` : "Reading current manuscript"}</span>
            )}
            <a className="admin-secondary-button" href={downloadUrl}>Download PDF</a>
          </div>
          {open && (
            <iframe
              className="manuscript-reader-frame"
              src={previewUrl}
              title={`PDF preview of ${paper.title}${activeVersion ? `, version ${activeVersion.number}` : ""}`}
            />
          )}
        </div>
      </dialog>
    </>
  );
}
