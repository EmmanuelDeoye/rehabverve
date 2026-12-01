// ai-image.js — call the generateBlogImage Cloud Function from the admin page.
//
//   const { url } = await RV.generateBlogImage({ title, summary, category, content });
//   post.img = url;          // a real image generated from THIS article
//
// Requires the admin to be signed in with Firebase Auth (the function checks they're an admin).
// Replaces any "pick a random/stock image" logic in the admin blog/news editor.
(function (global) {
    'use strict';

    const ENDPOINT = 'https://us-central1-tolexars-ac868.cloudfunctions.net/generateBlogImage';

    async function generateBlogImage(article) {
        const user = global.firebase && firebase.auth().currentUser;
        if (!user) throw new Error('Please sign in as an admin first.');
        const token = await user.getIdToken();

        const res = await fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify({
                title: article.title,
                summary: article.summary || article.description || '',
                category: article.category || '',
                content: article.content || ''
            })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) throw new Error(data.error || 'Image generation failed (' + res.status + ')');
        return data;   // { url, prompt }
    }

    global.RV = Object.assign(global.RV || {}, { generateBlogImage });
})(window);
