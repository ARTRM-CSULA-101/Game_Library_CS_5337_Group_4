import { supabase } from "./supabase-client.js";
import { esc, crop, rawg, api } from "./app.js"

const LIB_KEY = "gamelib.library";

const gallery = document.getElementById('favorites-gallery')

// can be used to add or delete games from favorites list
export async function updateFavorites(game_json) {
  // 1. Get the currently authenticated user
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  // nothing happens if a user isn't logged in
  if (authError || !user) {
    return
  }

  // 2. Update only the row matching their user ID
  const { data, error } = await supabase
    .from('users')
    .update({ 
      favorites: game_json, 
    })
    .eq('id', user.id)
    .select()

  if (error) {
    console.error('Error updating profile:', error.message)
  } else {
    console.log('Updated profile:', data)
  }
}

async function selectFavorites() {
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  // nothing happens if a user isn't logged in
  if (authError || !user) {
    try { return JSON.parse(localStorage.getItem(LIB_KEY)) || {}; } catch { return {}; }
  }

  const { data, error } = await supabase
    .from('users')
    .select('favorites')
    .eq('id', user.id)
    .single()

    if (error) {
      console.error('Error fetching profile:', error.message)
      return null
    }

    return data
}

async function getGame(game_id) {
  const game_data = await rawg('/games', {id: game_id})
  return game_data
}

async function renderFavorites() {
  const data = await selectFavorites()
  const favorites = data['favorites']
  const genres = Object.keys(favorites)
  gallery.innerHTML = genres.length ? genres.map((genre) => `
    <section class="row">
      <div class="section-head"><h2>${genre.charAt(0).toUpperCase() + genre.slice(1)}</h2></div>
      <div class="rail">
      ${favorites[genre].map((g) => `
        <button class='card' type='button' data-id='${g.id}'>
          <div class="card-img">
            ${g.image ? `<img src="${esc(crop(g.image))}" alt="" loading="lazy">` : ""}
          </div>
          <div class="card-body">
            <div class="plats"></div>
            <div class="card-title">${esc(g.name)}</div>
          </div>
        </button>`).join('')}
      </div>
    </section>`).join('') : `<p class="empty">Nothing here yet. Open a game and hit Add to library.</p>`
}

renderFavorites()