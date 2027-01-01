"use client";
import { useRef } from "react";

export function AuthorModal() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const openModal = () => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  };

  const closeModal = () => {
    const dialog = dialogRef.current;
    if (dialog && dialog.open) dialog.close();
  };

  return (
    <>
      <button
        type="button"
        className="author-trigger"
        onClick={openModal}
        aria-haspopup="dialog"
      >
        Author
      </button>
      <dialog
        ref={dialogRef}
        className="author-modal"
        aria-labelledby="author-modal-title"
        onClick={(e) => {
          if (e.target === dialogRef.current) closeModal();
        }}
      >
        <div className="author-modal-head">
          <h2 id="author-modal-title">Author</h2>
          <button
            type="button"
            className="author-close"
            onClick={closeModal}
            aria-label="Close author dialog"
          >
            ×
          </button>
        </div>
        <div className="author-modal-body">
          <div className="author-name">Alex Liu</div>
          <p>
            Junior Computer Science student at the University of Florida. Creator of Saturday Lab and{" "}
            <a
              className="modal-inline-link"
              href="https://heimweh17.github.io/court-lab/"
              target="_blank"
              rel="noreferrer"
            >
              Court Lab ↗
            </a>
            .
          </p>
          <div className="author-links">
            <a href="https://aliu.me" target="_blank" rel="noreferrer">
              aliu.me ↗
            </a>
            <a href="https://github.com/heimweh17" target="_blank" rel="noreferrer">
              GitHub ↗
            </a>
            <a href="mailto:haozhouliu17@gmail.com">haozhouliu17@gmail.com</a>
          </div>
        </div>
      </dialog>
    </>
  );
}
