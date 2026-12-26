/* Free study PDFs: asks three open catalogues about a topic, from the visitor's browser.
   No server and no keys. Each catalogue fills its own section, so one that fails or is
   slow never holds back the others.

   Only catalogues of legally free works are used. The Internet Archive is left out on
   purpose: its top hits for a subject are scans of textbooks still under copyright. */
(function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var STEP = 10; // results shown at first, and added by each "Show more"
    var current = null; // AbortController of the running search

    /* ---- small helpers ---- */
    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        return e;
    }
    function safe(url) { return /^https?:\/\//i.test(url || '') ? url : null; }
    function link(url, text, cls) {
        var a = el('a', cls, text);
        a.href = url; a.target = '_blank'; a.rel = 'noopener';
        return a;
    }
    function plain(html) { // text of a title or description that may hold HTML
        return new DOMParser().parseFromString(html || '', 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
    }
    function words(s) { return s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []; }
    function getJSON(url, signal) {
        return fetch(url, { signal: signal }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        });
    }
    // does the link go to the file itself, not to a page about it?
    function isFile(url) { return /\.pdf($|[?#])|\/pdf\/|type=pdf|\/bitstreams?\//i.test(url); }

    /* ---- Open Textbook Library: whole textbooks ---- */
    function books(q, signal) {
        var page = function (n) {
            return getJSON('https://open.umn.edu/opentextbooks/textbooks.json?q=' + encodeURIComponent(q) + '&page=' + n, signal);
        };
        return page(1).then(function (first) {
            if (!first.links || !(first.links.total_pages > 1)) return first.data;
            return page(2).then(function (second) { return first.data.concat(second.data); },
                                function () { return first.data; });
        }).then(function (data) {
            var want = words(q), phrase = want.join(' ');
            return data.map(function (t, i) {
                var title = words(plain(t.title)), about = plain(t.description);
                var subjects = t.subjects.map(function (s) { return s.name.toLowerCase(); });
                var has = function (list) { return want.every(function (w) { return list.indexOf(w) >= 0; }); };
                var score = title.join(' ').indexOf(phrase) >= 0 ? 4 : has(title) ? 3
                    : subjects.indexOf(phrase) >= 0 ? 2 : words(about).join(' ').indexOf(phrase) >= 0 ? 1 : 0;
                var of = function (type) {
                    return t.formats.filter(function (f) { return f.type === type && safe(f.url) && !(f.price && f.price.cents); })
                        .map(function (f) { return f.url; });
                };
                var pdfs = of('PDF'), pdf = pdfs.filter(isFile)[0] || pdfs[0], web = of('Online')[0];
                return {
                    title: plain(t.title), about: about, pdf: pdf, web: web, page: safe(t.url),
                    by: [people(t.contributors.map(function (c) {
                        return c.name || [c.first_name, c.middle_name, c.last_name].filter(Boolean).join(' ');
                    })), t.copyright_year],
                    score: score + (pdf ? 0.5 : 0), at: i
                };
            }).filter(function (b) { return b.score >= 1 && (b.pdf || b.web); })
                .sort(function (a, b) { return b.score - a.score || a.at - b.at; });
        });
    }

    /* ---- OpenAlex: lecture notes and introductions with a free PDF ---- */
    // papers about teaching a subject, not explaining it
    var ABOUT_TEACHING = /\b(students?|teaching|teachers?|curriculum|classrooms?|learners?|pedagog\w*|book reviews?|reviews? of|video lectures|attendance|achievement|learning outcomes)\b/i;
    function notes(q, signal) {
        // letters and digits only: , : | and quotes have a meaning in this query language
        var topic = words(q).filter(function (w) { return !/^(and|or|not)$/.test(w); }).join(' ');
        if (!topic) return Promise.resolve([]);
        var filter = 'title.search:"' + topic + '" AND ("lecture notes" OR "lectures on" OR "introduction to" OR primer),open_access.is_oa:true,from_publication_date:1950-01-01';
        return getJSON('https://api.openalex.org/works?per-page=50&select=title,publication_year,authorships,best_oa_location&filter=' +
            encodeURIComponent(filter), signal).then(function (d) {
            return d.results.map(function (w) {
                var at = w.best_oa_location || {};
                return {
                    title: plain(w.title), pdf: safe(at.pdf_url), page: safe(at.landing_page_url),
                    by: [people(w.authorships.map(function (a) { return a.author.display_name; })), w.publication_year]
                };
            }).filter(function (n) {
                return n.pdf && !ABOUT_TEACHING.test(n.title) && !/vixra\.org|wordpress\.com/i.test(n.pdf);
            });
        });
    }

    /* ---- Wikibooks: read on the web ---- */
    function wiki(q, signal) {
        var search = words(q).map(function (w) { return 'intitle:' + w; }).join(' ');
        return getJSON('https://en.wikibooks.org/w/api.php?action=query&list=search&srlimit=50&srprop=&format=json&origin=*&srsearch=' +
            encodeURIComponent(search), signal).then(function (d) {
            var seen = {}, out = [];
            d.query.search.forEach(function (p) {
                var book = p.title.split('/')[0]; // a chapter is "Book/Chapter": list the book once
                if (seen[book] || /^[^ ]+:/.test(book)) return;
                seen[book] = 1;
                out.push({ title: book, web: 'https://en.wikibooks.org/wiki/' + encodeURIComponent(book.replace(/ /g, '_')), by: ['Wikibooks'] });
            });
            return out;
        });
    }

    function people(names) {
        names = names.filter(Boolean);
        return names.length > 3 ? names.slice(0, 3).join(', ') + ' and others' : names.join(', ');
    }

    /* ---- drawing ---- */
    function item(r) {
        var box = el('article', 'item'), h = el('h3');
        h.append(link(r.pdf || r.web || r.page, r.title));
        box.append(h);
        var by = r.by.filter(Boolean).join(', ');
        if (by) box.append(el('p', 'by', by));
        if (r.about) box.append(el('p', 'about', r.about));
        var links = el('div', 'links');
        if (r.pdf) links.append(link(r.pdf, isFile(r.pdf) ? 'PDF' : 'PDF (on its page)', 'pdf'));
        if (r.web) links.append(link(r.web, 'Read online'));
        if (r.page) links.append(link(r.page, 'About'));
        box.append(links);
        return box;
    }
    function draw(list, results) {
        var shown = 0, more = el('button', 'show-more', 'Show more');
        more.type = 'button';
        var add = function () {
            more.remove();
            results.slice(shown, shown + STEP).forEach(function (r) { list.append(item(r)); });
            shown += STEP;
            if (shown < results.length) list.append(more);
        };
        more.addEventListener('click', function () {
            var next = shown; add();
            list.querySelectorAll('.item')[next].querySelector('a').focus();
        });
        add();
    }
    // the same book can come from two places, or in two editions with one title and author
    function unique(results) {
        var seen = {};
        return results.filter(function (r) {
            var key = words(r.title).join(' ') + '|' + r.by[0];
            if (seen[key]) return false;
            return (seen[key] = true);
        });
    }
    function places(q) {
        var e = encodeURIComponent, list = $('more').querySelector('ul');
        list.textContent = '';
        [['PDF lecture notes, with Google', 'https://www.google.com/search?q=' + e(q + ' lecture notes filetype:pdf')],
         ['MIT OpenCourseWare', 'https://ocw.mit.edu/search/?q=' + e(q)],
         ['arXiv', 'https://arxiv.org/search/?searchtype=title&query=' + e(q + ' lecture notes')],
         ['Directory of Open Access Books', 'https://directory.doabooks.org/discover?query=' + e(q)]
        ].forEach(function (p) { var li = el('li'); li.append(link(p[1], p[0])); list.append(li); });
    }

    function search(q) {
        if (current) current.abort();
        var run = current = new AbortController();
        $('q').value = q;
        document.title = q ? q + ' | Free study PDFs' : 'Free study PDFs';
        $('results').hidden = !q;
        $('examples').hidden = !!q;
        $('status').textContent = '';
        if (!q) return;
        places(q);
        var total = 0;
        Promise.all([['books', books], ['notes', notes], ['wiki', wiki]].map(function (s) {
            var list = $(s[0]).querySelector('.list');
            list.textContent = '';
            list.append(el('p', 'note', 'Searching…'));
            var slow = setTimeout(function () { late = true; own.abort(); }, 20000), late = false;
            var own = new AbortController();
            run.signal.addEventListener('abort', function () { own.abort(); });
            return s[1](q, own.signal).then(function (results) {
                if (run.signal.aborted) return;
                results = unique(results);
                total += results.length;
                list.textContent = '';
                if (results.length) draw(list, results);
                else list.append(el('p', 'note', 'Nothing here for this topic.'));
            }, function () {
                if (run.signal.aborted) return;
                list.textContent = '';
                list.append(el('p', 'note', late ? 'This source took too long to answer.' : 'This source could not be reached. Try again in a minute.'));
            }).finally(function () { clearTimeout(slow); });
        })).then(function () {
            if (run.signal.aborted) return;
            $('status').textContent = total ? total + (total === 1 ? ' result' : ' results')
                : 'No results. Try a broader topic, in English, or the links below.';
        });
    }

    /* ---- the topic lives in the address (?q=), so a search can be shared and Back works ---- */
    function topic() { return (new URLSearchParams(location.search).get('q') || '').trim().slice(0, 100); }
    function go(q) {
        history.pushState(null, '', q ? '?q=' + encodeURIComponent(q).replace(/%20/g, '+') : './');
        search(q);
    }
    $('form').addEventListener('submit', function (e) {
        e.preventDefault();
        var q = $('q').value.trim();
        if (q) { $('q').blur(); go(q); }
    });
    $('examples').addEventListener('click', function (e) {
        if (e.target.tagName !== 'A' || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        go(e.target.textContent);
    });
    addEventListener('popstate', function () { search(topic()); });
    search(topic());
    if (!topic() && matchMedia('(hover: hover)').matches) $('q').focus();
})();
