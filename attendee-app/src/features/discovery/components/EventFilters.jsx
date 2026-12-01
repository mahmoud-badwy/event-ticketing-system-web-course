import React, { useEffect, useState } from 'react';
import { useAuth } from '../../../../../shared/AuthContext.jsx';
import { categoryLabel } from '../utils/format.js';

export default function EventFilters({ applied, onApply, onClear }) {
  const { request } = useAuth();
  const [form, setForm] = useState(applied);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    request('/attendee/events/categories')
      .then(data => { if (active) setCategories(data.categories); })
      .catch(() => { if (active) setCategories([]); });
    return () => { active = false; };
  }, [request]);

  const change = e => setForm(current => ({ ...current, [e.target.name]: e.target.value }));

  function submit(e) {
    e.preventDefault();
    if (form.from && form.to && form.from > form.to) {
      setError('The "From" date must be on or before the "To" date.');
      return;
    }
    setError('');
    onApply(form);
  }

  const hasFilters = Object.values(applied).some(Boolean);

  return (
    <form className="ev-filters account" onSubmit={submit} role="search" aria-label="Search and filter events">
      <label className="ev-search">Search
        <input name="q" type="search" value={form.q} onChange={change} maxLength={100} placeholder="Title, venue or description" />
      </label>
      <label>Category
        <select name="category" value={form.category} onChange={change}>
          <option value="">All categories</option>
          {categories.map(c => <option key={c} value={c}>{categoryLabel(c)}</option>)}
          {form.category && !categories.includes(form.category) && <option value={form.category}>{categoryLabel(form.category)}</option>}
        </select>
      </label>
      <label>From<input name="from" type="date" value={form.from} onChange={change} /></label>
      <label>To<input name="to" type="date" value={form.to} min={form.from || undefined} onChange={change} /></label>
      <small>Dates are filtered in UTC.</small>
      <div className="ev-filter-actions">
        <button className="primary">Search</button>
        {hasFilters && <button type="button" onClick={onClear}>Clear filters</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
