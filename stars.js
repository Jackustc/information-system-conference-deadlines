// A star follows a conference series across editions. Only legacy saves use edition IDs.
globalThis.ISStars = (() => {
  const clean = value => typeof value === 'string' ? value.trim() : '';
  const series = e => clean(e?.series) || clean(e?.id).replace(/-\d{4}$/, '');
  const active = data => data.lists.find(list => list.id === data.active);
  const strings = values => (Array.isArray(values) ? values : []).map(clean).filter(Boolean);
  const duplicate = (lists, name, except) => lists.some(list =>
    list.id !== except && list.name.toLowerCase() === name.toLowerCase());

  function restore(raw, legacy) {
    const lists = [];
    for (const row of Array.isArray(raw?.lists) ? raw.lists : []) {
      const id = clean(row?.id), name = clean(row?.name);
      if (!id || lists.some(list => list.id === id)) continue;
      if (!name || name.length > 40 || duplicate(lists, name)) continue;
      lists.push({ id, name, stars: [...new Set(strings(row.stars))] });
    }
    if (!lists.length) {
      const stars = strings(legacy).map(id => series({ id })).filter(Boolean);
      lists.push({ id: 'default', name: 'My conferences', stars: [...new Set(stars)] });
    }
    return { active: lists.some(list => list.id === raw?.active) ? raw.active : lists[0].id, lists };
  }

  function toggle(data, event) {
    const id = series(event), stars = active(data).stars;
    if (!id) throw new Error('This event needs a series ID.');
    const index = stars.indexOf(id);
    if (index < 0) stars.push(id);
    else stars.splice(index, 1);
    return index < 0;
  }

  function listName(data, value, except) {
    const name = clean(value);
    if (!name) throw new Error('Enter a list name.');
    if (name.length > 40) throw new Error('Use 40 characters or fewer for the list name.');
    if (duplicate(data.lists, name, except)) throw new Error('A list with this name already exists.');
    return name;
  }

  function add(data, value) {
    const name = listName(data, value);
    let n = data.lists.length + 1;
    while (data.lists.some(list => list.id === 'list-' + n)) n++;
    data.active = 'list-' + n;
    data.lists.push({ id: data.active, name, stars: [] });
  }
  function rename(data, value) {
    active(data).name = listName(data, value, data.active);
  }
  function remove(data) {
    if (data.lists.length === 1) throw new Error('Keep at least one list.');
    data.lists.splice(data.lists.indexOf(active(data)), 1);
    data.active = data.lists[0].id;
  }
  function select(data, id) {
    if (!data.lists.some(list => list.id === id)) throw new Error('This list no longer exists.');
    data.active = id;
  }
  return { series, restore, active, toggle, add, rename, remove, select };
})();
