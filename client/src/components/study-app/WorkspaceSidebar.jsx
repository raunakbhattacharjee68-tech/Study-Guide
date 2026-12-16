import { Link } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  FileText,
  LogOut,
  MessageCircle,
  Plus,
  Trophy,
  X,
} from "lucide-react";
import { MODE_META } from "./studyUtils";

const MODE_NAV_ITEMS = [
  { key: "study", label: "Study Room", Icon: MessageCircle },
  { key: "arena", label: "Exam & Quiz Arena", Icon: Trophy },
  { key: "materials", label: "Materials & Syllabus", Icon: FileText },
  { key: "summaries", label: "Summarize", Icon: BookOpen },
];

/**
 * Left navigation sidebar for switching subjects, workspace modes, and signing out.
 */
export default function WorkspaceSidebar({
  open,
  onClose,
  subjects,
  currentSubject,
  mode,
  onSelectSubject,
  onSelectMode,
  onAddSubject,
  user,
  onLogout,
}) {
  return (
    <>
      <aside className={`ws-sidebar${open ? " ws-sidebar--open" : ""}`}>
        <div className="ws-brand-row">
          <Link className="wordmark" to="/">
            StudyGroup<span>AI</span>
          </Link>
          <button
            type="button"
            className="ws-icon-btn ws-mobile-btn"
            aria-label="Close sidebar"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <Link
          to="/"
          className="ws-nav-btn"
          style={{ padding: "8px 10px", fontSize: 14 }}
        >
          <ArrowLeft size={15} /> Back to home
        </Link>

        <div className="ws-section-label">
          <span>Subjects</span>
          <button
            type="button"
            className="ws-icon-btn"
            aria-label="Add subject"
            onClick={onAddSubject}
          >
            <Plus size={14} />
          </button>
        </div>

        <div className="ws-subject-list">
          {subjects.length === 0 ? (
            <button
              type="button"
              className="ws-subject-pill"
              onClick={onAddSubject}
            >
              <span className="ws-avatar">+</span>
              <span className="ws-subject-meta">
                <b>Add subject</b>
                <small>Name + text syllabus</small>
              </span>
            </button>
          ) : (
            subjects.map((subject) => {
              const isSelected = currentSubject?._id === subject._id;
              return (
                <button
                  type="button"
                  key={subject._id}
                  className={`ws-subject-pill${isSelected ? " ws-subject-pill--active" : ""}`}
                  onClick={() => {
                    onSelectSubject(subject);
                    onClose();
                  }}
                >
                  <span className="ws-avatar">
                    {(subject.name || "S").slice(0, 2).toUpperCase()}
                  </span>
                  <span className="ws-subject-meta">
                    <b>{subject.name}</b>
                    <small>
                      {isSelected
                        ? `Active in ${MODE_META[mode].title}`
                        : "Select for mode"}
                    </small>
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="ws-section-label">
          <span>Modes</span>
        </div>

        {MODE_NAV_ITEMS.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            className={`ws-nav-btn${mode === key ? " ws-nav-btn--active" : ""}`}
            onClick={() => {
              onSelectMode(key);
              onClose();
            }}
          >
            <Icon size={17} /> {label}
          </button>
        ))}

        <div className="ws-profile">
          <div className="ws-profile-user">
            <span className="ws-avatar ws-profile-avatar">
              {(user?.name || "S").slice(0, 1).toUpperCase()}
            </span>
            <div className="ws-profile-meta">
              <b title={user?.name || "Student"}>{user?.name || "Student"}</b>
              <small title={user?.email}>{user?.email}</small>
            </div>
          </div>
          <button
            type="button"
            className="ws-icon-btn ws-logout-btn"
            aria-label="Sign out"
            title="Sign out"
            onClick={onLogout}
          >
            <LogOut size={15} />
          </button>
        </div>
      </aside>

      {open && (
        <button
          type="button"
          className="ws-scrim"
          aria-label="Close sidebar"
          onClick={onClose}
        />
      )}
    </>
  );
}
