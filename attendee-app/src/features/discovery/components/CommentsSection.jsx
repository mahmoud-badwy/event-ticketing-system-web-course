import React, { useEffect, useState } from 'react';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import { formatDateTime, friendlyError } from '../utils/format.js';

const MAX = 2000;
const PAGE_SIZE = 10;

export default function CommentsSection({ eventId }) {
  const { request } = useAuth();
  const [comments, setComments] = useState(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);

  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState('');
  const [notice, setNotice] = useState('');
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState('');
  const [summarizing, setSummarizing] = useState(false);
  async function generateSummary() {
    setSummarizing(true); setSummaryError('');
    try { setSummary(await request(url + '/summary')); } catch (err) { setSummaryError(friendlyError(err)); } finally { setSummarizing(false); }
  }

  const url = `/attendee/events/${eventId}/comments`;

  useEffect(() => {
    let active = true;
    setComments(null); setLoadError(''); setPage(1);
    request(`${url}?limit=${PAGE_SIZE}`)
      .then(data => { if (active) { setComments(data.comments); setHasMore(data.pagination.hasMore); } })
      .catch(err => { if (active) setLoadError(friendlyError(err)); });
    return () => { active = false; };
  }, [url, request]);

  async function loadMore() {
    setLoadingMore(true); setLoadError('');
    try {
      const data = await request(`${url}?limit=${PAGE_SIZE}&page=${page + 1}`);
      setComments(current => [...current, ...data.comments.filter(c => !current.some(old => old.id === c.id))]);
      setHasMore(data.pagination.hasMore);
      setPage(page + 1);
    } catch (err) {
      setLoadError(friendlyError(err));
    } finally {
      setLoadingMore(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (!text.trim()) { setPostError('Write something before posting.'); return; }
    setPosting(true); setPostError(''); setNotice('');
    try {
      const { comment } = await request(url, { method: 'POST', body: { text } });
      const latest = await request(`${url}?limit=${PAGE_SIZE}`);
      setComments(latest.comments); setPage(1); setHasMore(latest.pagination.hasMore); setSummary(null);
      setText('');
      setNotice('Your comment was posted.');
    } catch (err) {
      setPostError(friendlyError(err));
    } finally {
      setPosting(false);
    }
  }

  return (
    <section className="account ev-comments" aria-labelledby="comments-title">
      <h2 id="comments-title">Comments</h2>
      <button type="button" disabled={summarizing} onClick={generateSummary}>{summarizing ? 'Summarizing…' : 'Generate AI summary'}</button>
      {summaryError && <p className="error" role="alert">{summaryError}</p>}
      {summary && <div role="status"><h3>AI comment summary</h3><p>{summary.summary || 'No comments to summarize.'}</p>{summary.count > 0 && <small>Based on {summary.count} recent comments. AI may make mistakes.</small>}</div>}

      <form className="ev-comment-form" onSubmit={submit}>
        <label htmlFor="comment-text">Add a comment</label>
        <textarea id="comment-text" value={text} onChange={e => setText(e.target.value)} maxLength={MAX} rows={3}
          placeholder="Share a question or what you think about this event" aria-describedby="comment-count" />
        <div className="ev-comment-actions">
          <small id="comment-count">{text.length} / {MAX}</small>
          <button className="primary" disabled={posting || !text.trim()}>{posting ? 'Posting…' : 'Post comment'}</button>
        </div>
        {postError && <p className="error" role="alert">{postError}</p>}
        {notice && <p className="ev-success" role="status">{notice}</p>}
      </form>

      {loadError && <p className="error" role="alert">{loadError}</p>}
      {!loadError && comments === null && <p role="status">Loading comments…</p>}
      {comments?.length === 0 && <p>No comments yet. Be the first to say something.</p>}
      {comments?.length > 0 && (
        <ol className="ev-comment-list">
          {comments.map(c => (
            <li key={c.id}>
              <p className="ev-comment-head"><strong>{c.author}</strong> · <time dateTime={c.createdAt}>{formatDateTime(c.createdAt)}</time></p>
              <p className="ev-comment-text">{c.text}</p>
            </li>
          ))}
        </ol>
      )}
      {hasMore && <button type="button" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Show older comments'}</button>}
    </section>
  );
}
