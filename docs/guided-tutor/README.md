# Guided Tutor: Plan

**Goal:** Turn the Study Room tutor from a "you ask, it answers" chatbot into a tutor that leads the lesson. It should:

1. Go through the syllabus topics in **dependency order** (using the prerequisite graph).
2. **Explain** each topic in its own words, one subtopic at a time.
3. **Point to the uploaded notes** for each part ("Read: *DBMS Notes, p. 14, Normalization*").
4. **Ask questions now and then**, and always when it thinks a topic has been fully covered. It moves on only when the student shows they understand, and goes back to review when they don't.

This file is only a plan. No code has been changed yet.

---

## 1. What already exists

| Piece | Where | Use in this feature |
|---|---|---|
| Syllabus → topics, subtopics, prerequisites | `ai-service/app/ingestion/topic_extractor.py` (`ExtractedTopic`) | The source of the topic order and of the subtopics that become lesson segments |
| Prerequisite graph (nodes, edges, weights, PYQ frequency) | `server/src/models/PrerequisiteGraph.js`, `GET /mastery/prerequisites/{course_id}` | Topological ordering |
| Per-topic mastery (score, history, SM-2 fields) | `server/src/models/Mastery.js` | Skip topics already mastered; record lesson results |
| Notes retrieval (hybrid + rerank, `document_types=["notes"]`) | `graphs/study_room/graph.py::_search_notes_scoped_by_syllabus` | Fetch note passages for each subtopic |
| Tutor agent with structured output and citations | `agents/tutor/agent.py`, `prompts.py` | Base for the new "teach segment" agent |
| Quizmaster agent | `agents/quizmaster/` | Writes the check questions |
| Study Room LangGraph + in-memory `StudyRoomSessionStore` | `graphs/study_room/` | Where the new graph will live |
| Citation UI | `CitationPill.jsx`, `CitationDrawer.jsx` | Lets the student open a referenced page |

**Gaps to close:**
- `PrerequisiteGraph.nodes` does **not** store `subtopics`. Add them.
- The mastery update endpoint (`update_topic_mastery`) is a `TODO`.
- Session memory is only in memory. Lesson progress has to survive restarts.

---

## 2. Architecture overview

```mermaid
flowchart TD
    A[Student opens Lesson Mode] --> B[Curriculum Planner]
    B -->|topological order minus mastered topics| C[Pick next topic]
    C --> D[Build lesson plan: segments = subtopics]
    D --> E[Retrieve notes for segment]
    E --> F[Teach segment: explain, then refer to notes]
    F --> G{Check policy}
    G -->|mid-topic check| H[Ask quick question]
    G -->|segments left| E
    G -->|topic looks complete| I[Topic check: 1-3 questions]
    H --> J[Grade answer]
    I --> J
    J -->|correct| K{More segments?}
    K -->|yes| E
    K -->|no, topic passed| L[Update mastery and mark topic done]
    J -->|wrong| M[Remediate: re-explain or revisit prerequisite]
    M --> E
    L --> C
```

The new graph sits next to the existing Study Room graph (`graphs/guided_tutor/`). It reuses the retriever, the tutor prompt style, the quizmaster and the citation format.

---

## 3. Components

### 3.1 Curriculum Planner (deterministic, no LLM)
`ai-service/app/graphs/guided_tutor/planner.py`

- Load `prerequisitegraphs` for `(userId, courseId)` and all `masteries` rows.
- Sort the topics with **Kahn's topological sort**. When several topics are ready at the same time, break the tie by:
  1. `topicWeights` / `pyqFrequency` (higher first)
  2. original syllabus order
- **Skip** a topic if `mastery.score ≥ 0.8` (configurable). Keep it in the path, marked `mastered`, so the UI can show it.
- **Gate** a topic: it becomes `available` only when every `hard` prerequisite is `done` or `mastered`. `soft` and `recommended` edges affect order only.
- **Cycles:** if the LLM produced a cycle, drop the edge with the lowest weight and log it. Never fail the whole plan.
- Output: `LearningPath = [{topic_id, topic_name, status: locked|available|in_progress|done|mastered, subtopics}]`.

### 3.2 Lesson Plan per topic
- Segments = the topic's `subtopics`. If it has none, ask a cheap LLM to split the topic into 2–5 teachable segments, using the retrieved notes for that topic.
- Each segment stores `{title, status, note_refs[], checked: bool}`.

### 3.3 Teach-Segment Agent ("explain, then refer")
`ai-service/app/agents/guided_tutor/teacher.py`, built on `run_tutor_agent`.

**Retrieval query:** `"{topic_name}: {segment_title}"`, notes only, `top_k=6`. Also pass the names of the prerequisite topics, so the explanation can link back to them ("Recall from *Functional Dependencies*…").

**Structured output:**
```python
class LessonSegmentOutput(BaseModel):
    explanation_markdown: str          # own-words explanation, intuition first, then formal
    worked_example_markdown: str | None
    note_references: list[int]         # 1-based chunk indices -> Citation objects
    read_along_hint: str               # "Now read p.14 §3.2 where the notes prove ..."
    key_terms: list[str]
    segment_is_tricky: bool            # LLM thinks students often get this wrong
    topic_coverage_complete: bool      # LLM thinks the whole topic has now been covered
```

**Prompt rules:**
- Teach **only** the current segment, in short paragraphs.
- Explain in your own words **first**. **Then** direct the student to the exact note passage (`[doc, p. N]`) and say what to look for there. Do not just repeat the notes back.
- If the notes do not cover the segment, say so and teach from general knowledge (same fallback as today's tutor prompt).
- Pass in the list of segments already taught and the misconceptions found earlier, so the tutor builds on them instead of repeating itself.

### 3.4 Check Policy: when to ask a question
A deterministic function, `should_check(state) -> "none" | "quick" | "topic"`. The LLM's flags feed into it.

| Condition | Action |
|---|---|
| All segments taught, **or** `topic_coverage_complete == True` | `topic` check (always) |
| `segment_is_tricky == True` | `quick` check |
| 2 or more segments taught since the last check | `quick` check |
| Student said "I know this" / topic mastery ≥ 0.6 | Skip quick checks, but still do the topic check |
| Otherwise | `none`: continue to the next segment |

The topic is never marked done on the LLM's flag alone. The student has to pass the topic check.

### 3.5 Question and Grading
- **Question generation:** reuse the quizmaster with `{topic, segments_covered, note_chunks, difficulty}`. Use one question for a quick check and 2–3 for a topic check. Mix MCQ, short answer and "explain why".
- **Grading agent** (`grader.py`):
  ```python
  class GradeOutput(BaseModel):
      score: float              # 0..1
      is_correct: bool
      misconception: str | None
      feedback_markdown: str    # cites notes where the right answer is
      weak_segment: str | None  # which segment the error came from
  ```
- **Pass rule:** average topic-check score ≥ 0.7.
- **When the student fails:**
  1. Re-teach `weak_segment` from a different angle (analogy or another worked example), then ask again.
  2. After 2 fails on the same segment, check whether a **prerequisite** has low mastery. If it does, insert a short review of that prerequisite ("Let's quickly revisit *Attribute Closure*"), then come back.
  3. Add every misconception to the existing `mistake_log`, so the Summarizer cheat sheet keeps working.

### 3.6 Mastery Update
- Finish the `update_topic_mastery` endpoint. Write `history` entries with `source: "session"`, update `score` (for example, an EMA of check scores) and set `nextReviewAt` with the SM-2 fields that already exist.
- This also feeds Quiz Arena weak spots, so both modes share one model of what the student knows.

### 3.7 Handling student messages during a lesson
In lesson mode, each student message is classified first (extend `agents/router`):

| Intent | Behaviour |
|---|---|
| `answer` (a check question is pending) | → grade |
| `continue` / "next" | → next segment |
| `confused` / "explain again" | → re-teach the current segment more simply |
| `skip` / "I know this" | → jump to the topic check immediately |
| `side_question` | → answer with the existing tutor flow, then offer to resume the lesson |
| `claim` | → existing Skeptic flow |

---

## 4. State and persistence

```python
class GuidedTutorState(TypedDict, total=False):
    user_id: str; course_id: str; session_id: str
    learning_path: list[PathTopic]
    current_topic_id: str
    segments: list[Segment]
    current_segment_idx: int
    segments_since_check: int
    pending_question: CheckQuestion | None
    topic_check_scores: list[float]
    remediation_attempts: dict[str, int]   # segment -> fails
    review_stack: list[str]                # prerequisite topics inserted for review
    mistake_log: list[MistakeEntry]
    last_intent: str
```

- **Persist** this state in Mongo, in `Session.context.lessonState` (Session already has `currentTopic` and `topicIds`). Use the session `mode: "guided_lesson"` (add it to the enum). The in-memory `StudyRoomSessionStore` is not enough here.
- Alternative: a LangGraph Mongo checkpointer with `interrupt()` at the "wait for student" nodes. That is cleaner, but adds a dependency. Start with explicit state; the checkpointer can come later.

---

## 5. LangGraph layout
`ai-service/app/graphs/guided_tutor/graph.py`

```mermaid
flowchart LR
    START --> load_state
    load_state --> classify_intent
    classify_intent -->|start or continue| select_topic
    classify_intent -->|answer| grade
    classify_intent -->|side_question| side_tutor
    classify_intent -->|confused| retrieve
    select_topic --> retrieve
    retrieve --> teach_segment
    teach_segment --> check_policy
    check_policy -->|none| save_state
    check_policy -->|quick or topic| ask_question
    ask_question --> save_state
    grade -->|pass, topic done| update_mastery
    grade -->|pass, more segments| save_state
    grade -->|fail| remediate
    remediate --> retrieve
    update_mastery --> save_state
    side_tutor --> save_state
    save_state --> END
```

Each HTTP call runs **one turn** and stops at a point where the tutor is waiting for the student: after a segment ("Continue?") or after a question. The tutor never sends a stream of messages nobody asked for.

---

## 6. API

**AI service** (`api/v1/endpoints/guided_tutor.py`):

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/guided-tutor/path/{user_id}/{course_id}` | Learning path with topic statuses |
| `POST` | `/guided-tutor/start` | `{user_id, course_id, session_id, topic_id?}`: start at the next available topic or a chosen one |
| `POST` | `/guided-tutor/turn` | `{session_id, message?, action: continue\|answer\|confused\|skip}` → `GuidedTurnResponse` |

```python
class GuidedTurnResponse(BaseModel):
    kind: Literal["explanation", "question", "feedback", "topic_complete", "path_complete"]
    response: str
    citations: list[Citation]
    question: CheckQuestion | None
    progress: {topic_id, segment_idx, segments_total, path_done, path_total}
    learning_path: list[PathTopic] | None   # only when it changed
```

**Node server:** add proxy routes in `sessionController.js` (auth plus tenant check), and save messages to `Session.context.messages` with `agent: "tutor"` and `metadata.kind`.

---

## 7. Frontend
- **Mode toggle** in `StudyRoomView.jsx`: *Free chat* / *Guided lesson*.
- **Path panel** (in `WorkspaceSidebar` or a drawer): reuse `PrerequisiteGraphView.jsx`, highlight the current topic, grey out locked topics, tick done ones.
- **Lesson feed:** explanation messages show citation pills, plus a **"Read in notes"** button that opens `CitationDrawer` at the cited page.
- **Action bar** under the last tutor message: `Continue` · `Explain again` · `I know this` · free-text box.
- **Question card:** MCQ buttons or a short-answer box, then a feedback bubble.
- **Progress:** "Topic 3/12 · Segment 2/4".
- **Topic-complete card:** summary, score, "Next: *BCNF*".

---

## 8. Files to add or change

```
ai-service/app/graphs/guided_tutor/{__init__,state,planner,policy,graph}.py   NEW
ai-service/app/agents/guided_tutor/{teacher,grader,prompts}.py                NEW
ai-service/app/api/v1/endpoints/guided_tutor.py                               NEW
ai-service/app/api/v1/routers.py                       register router
ai-service/app/schemas/agent.py                        LessonSegmentOutput, GradeOutput, CheckQuestion
ai-service/app/agents/router/agent.py                  lesson intents
ai-service/app/ingestion/topic_extractor.py            persist subtopics on graph nodes
ai-service/app/api/v1/endpoints/mastery.py             implement update_topic_mastery
server/src/models/PrerequisiteGraph.js                 nodes.subtopics: [String]
server/src/models/Session.js                           mode 'guided_lesson', context.lessonState
server/src/controllers/sessionController.js            proxy routes
client/src/services/api.js                             guidedTutor API calls
client/src/components/study-app/StudyRoomView.jsx      mode toggle + lesson feed
client/src/components/study-room/LessonActionBar.jsx   NEW
client/src/components/study-room/CheckQuestionCard.jsx NEW
client/src/hooks/useGuidedLesson.js                    NEW
```

---

## 9. Build order

1. **Planner + path endpoint.** Topological sort, mastery filter, unit tests (cycles, ties, mastered skip). Show the path in the UI as read-only.
2. **Teach loop without questions.** `start`/`turn` with `continue` only: retrieve, teach the segment, cite the notes. Persist state.
3. **Check policy + questions + grading.** Quick checks and topic checks, the pass/fail rule, writes to `mistake_log`.
4. **Remediation + prerequisite review + mastery writes.**
5. **Intent handling.** Side questions, skip, confused. Resume the lesson after a side question.
6. **Polish.** Streaming, progress UI, a summary card per topic that reuses the Summarizer.

## 10. Testing
- `tests/unit/test_guided_planner.py`: order respects edges, cycle is broken, mastered topics are skipped, tie-break works.
- `tests/unit/test_check_policy.py`: decision table from §3.4.
- `tests/unit/test_guided_graph.py`: mock the LLMs (as `test_study_room_agents.py` does) and walk start → segments → topic check → fail → remediate → pass → next topic.
- Prompt eval: on a sample course, check that each explanation cites at least one note chunk when notes exist, and never teaches a segment ahead of the current one.

## 11. Open decisions
- Mastery threshold for skipping topics (0.8?) and the pass threshold (0.7?).
- Should students be allowed to jump to locked topics (with a warning), or only follow the path?
- One lesson session per course (resumable) or one per sitting?
- Interactive LaTeX/derivation questions: grade them with the LLM only, or also use `structured_verifier`?
