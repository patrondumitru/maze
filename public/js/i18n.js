// Romanian and Russian. The game's code and server speak English; this script
// swaps each piece of text for its translation as it appears on the page, so
// no other file needs to know about languages. Player-written text is marked
// translate="no" and left alone.
//
// Entry: [English, Romanian, Russian]. In the English column # matches a
// number and {} matches anything; translations refer to them as {1}, {2}…
// ({2t}: that part is game text, so translate it too).
(function () {
  'use strict';

  const TEXT = [
    // --- Menu ---
    ['LED Matrix Maze — a hidden-maze game for all ages', 'LED Matrix Maze — labirintul ascuns, pentru toate vârstele', 'LED Matrix Maze — тайный лабиринт для всех возрастов'],
    ['a hidden-maze party game', 'un labirint ascuns, de jucat împreună', 'тайный лабиринт для весёлой компании'],
    ['Daily maze', 'Labirintul zilei', 'Лабиринт дня'],
    ['One new maze a day, the same for everyone. Build a streak and share your result.', 'Un labirint nou pe zi, același pentru toți. Joacă zi de zi și arată-ți rezultatul.', 'Каждый день новый лабиринт, один для всех. Играй каждый день и делись результатом.'],
    ['Done today in # moves. 🔥 #-day streak. New maze tomorrow!', 'Gata pe azi, în {1} mutări. 🔥 Zile la rând: {2}. Mâine, alt labirint!', 'На сегодня готово, ходов: {1}. 🔥 Дней подряд: {2}. Завтра новый лабиринт!'],
    ['🔥 #-day streak! Play today to keep it going.', '🔥 Zile la rând: {1}! Joacă azi ca să continui.', '🔥 Дней подряд: {1}! Сыграй сегодня, чтобы не прервать серию.'],
    ['Solo', 'Singur', 'Один игрок'],
    ['Endless levels at your pace. Pick Explorer (great for kids), Classic or Daredevil.', 'Niveluri fără sfârșit, în ritmul tău. Alege Explorator (perfect pentru copii), Clasic sau Curajos.', 'Бесконечные уровни в своём темпе. Выбери: Исследователь (отлично для детей), Классика или Смельчак.'],
    ['Continue at level # · ⭐ # stars earned', 'Continuă la nivelul {1} · ⭐ Stele: {2}', 'Продолжить с уровня {1} · ⭐ Звёзд: {2}'],
    ['Secret gift maze', 'Labirint-cadou secret', 'Лабиринт-сюрприз'],
    ['Hide a name and a message inside a maze, and send it to someone you like.', 'Ascunde un nume și un mesaj într-un labirint și trimite-l cuiva drag.', 'Спрячь имя и послание в лабиринте и отправь тому, кто тебе дорог.'],
    ['Play together', 'Jucați împreună', 'Играть вместе'],
    ['Race your friends, or escape as a team. Send a link or let them scan a code.', 'Întreceți-vă sau evadați în echipă. Trimite un link sau lasă-i să scaneze un cod.', 'Соревнуйтесь или выбирайтесь командой. Отправь ссылку или дай отсканировать код.'],
    ['Big screen', 'Ecran mare', 'Большой экран'],
    ['(host / TV only)', '(doar gazda / TV)', '(только ведущий / ТВ)'],
    ["Put the whole maze on a TV for the audience. Needs a host pass — players can't open this mid-race.", 'Arată tot labirintul pe televizor, pentru public. Cere parola gazdei; jucătorii nu îl pot deschide în timpul cursei.', 'Покажи весь лабиринт зрителям на телевизоре. Нужен пропуск ведущего: игроки не могут открыть его во время гонки.'],
    ['On a phone at a party? Pick', 'Ești cu telefonul la o petrecere? Alege', 'Ты с телефоном на вечеринке? Выбирай'],
    ['. The', '.', '.'],
    ['is meant for one shared TV the host sets up.', 'este pentru un singur televizor, pregătit de gazdă.', 'нужен для одного общего телевизора, который готовит ведущий.'],
    ['On this network, others join at', 'În această rețea, ceilalți intră la', 'В этой сети остальные заходят по адресу'],
    ['▶ How to play', '▶ Cum se joacă', '▶ Как играть'],
    ['Controls', 'Comenzi', 'Управление'],
    ['Arrow keys / WASD', 'Săgeți / WASD', 'Стрелки / WASD'],
    ['Move one tile', 'Mută un pas', 'Шаг на одну клетку'],
    ['Swipe', 'Glisează', 'Свайп'],
    ['Move on touch screens (keep dragging to keep walking)', 'Mutare pe ecran tactil (ține apăsat și trage ca să mergi mai departe)', 'Ход на сенсорном экране (веди палец дальше, чтобы идти дальше)'],
    ['Restart the same maze', 'Reia același labirint', 'Начать тот же лабиринт заново'],
    ['New game', 'Joc nou', 'Новая игра'],
    ['Next level (after win)', 'Nivelul următor (după victorie)', 'Следующий уровень (после победы)'],
    ['Toggle settings', 'Deschide sau închide setările', 'Открыть или закрыть настройки'],
    ['Mystery items', 'Obiecte misterioase', 'Загадочные предметы'],
    ['Step on a glowing tile to find a mystery item. Choose:', 'Calcă pe o casetă luminoasă ca să găsești un obiect misterios. Alege:', 'Наступи на светящуюся клетку, чтобы найти загадочный предмет. Выбери:'],
    ['Use it immediately', 'Folosește-l imediat', 'Использовать сразу'],
    ['Pick up (store in inventory)', 'Ia-l (îl păstrezi în inventar)', 'Взять (положить в инвентарь)'],
    ['Discard it', 'Aruncă-l', 'Выбросить'],
    ['Walk away', 'Mergi mai departe', 'Уйти'],
    ['Leave it here for later', 'Lasă-l aici pentru mai târziu', 'Оставить на потом'],
    ['Inventory shortcuts', 'Scurtături pentru inventar', 'Клавиши инвентаря'],
    ['Use inventory slot 1/2/3', 'Folosește obiectul 1/2/3', 'Использовать предмет 1/2/3'],
    ['Drop inventory slot 1/2/3', 'Lasă jos obiectul 1/2/3', 'Положить предмет 1/2/3'],
    ['Some items you may find', 'Câteva obiecte pe care le poți găsi', 'Что можно найти'],
    ['Compass', 'Busolă', 'Компас'],
    ['— points toward exit for 10 seconds', '— arată spre ieșire timp de 10 secunde', '— 10 секунд указывает на выход'],
    ['Vision Boost', 'Vedere extinsă', 'Широкий обзор'],
    ['— expands your view for 10 moves', '— vezi mai departe timp de 10 mutări', '— расширяет обзор на 10 ходов'],
    ['Confusion', 'Confuzie', 'Растерянность'],
    ['— blinds you for 6 moves (trap)', '— nu vezi nimic 6 mutări (capcană)', '— ослепляет на 6 ходов (ловушка)'],
    ['Rotation Trap', 'Capcana rotitoare', 'Ловушка-вертушка'],
    ['— scrambles your controls for 10 moves', '— îți încurcă direcțiile 10 mutări', '— путает управление на 10 ходов'],
    ['Portal Stone', 'Piatra portalului', 'Камень портала'],
    ['— creates a teleport pair (level 3+)', '— creează două portaluri legate (de la nivelul 3)', '— создаёт пару порталов (с уровня 3)'],
    ['Full Map', 'Harta completă', 'Полная карта'],
    ['— reveals entire maze + exit for 1.5s', '— arată tot labirintul și ieșirea 1,5 s', '— показывает весь лабиринт и выход на 1,5 с'],
    ['Scout', 'Cercetaș', 'Разведчик'],
    ['— reveals maze for 3s but hides exit', '— arată labirintul 3 s, dar ascunde ieșirea', '— показывает лабиринт на 3 с, но прячет выход'],
    ['Radar Ping', 'Radar', 'Радар'],
    ['— shows exit direction for 4 seconds', '— arată direcția ieșirii 4 secunde', '— 4 секунды показывает направление к выходу'],
    ['Lucky Star', 'Steaua norocoasă', 'Счастливая звезда'],
    ['— bonus points (more if found early)', '— puncte bonus (mai multe dacă o găsești repede)', '— бонусные очки (чем раньше, тем больше)'],
    ['Key', 'Cheie', 'Ключ'],
    ['— unlocks a door shortcut (enable in Settings)', '— deschide o scurtătură (se activează din Setări)', '— открывает короткий путь (включается в настройках)'],
    ['Open', 'Deschide', 'Открой'],
    ['Settings', 'Setări', 'Настройки'],
    ['on the Solo page to enable patrol hazard, battery meter, inventory, portals, and more.', 'în modul Singur ca să activezi santinela, bateria, inventarul, portalurile și altele.', 'в одиночной игре, чтобы включить стража, батарею, инвентарь, порталы и другое.'],
    ['Language', 'Limba', 'Язык'],

    // --- Solo page ---
    ['LED Matrix Maze — Can you find the exit?', 'LED Matrix Maze — Găsești ieșirea?', 'LED Matrix Maze — Найдёшь выход?'],
    ['← Menu', '← Meniu', '← Меню'],
    ['Hidden maze — only your local LED view is revealed', 'Labirint ascuns — vezi doar ce e lângă tine', 'Тайный лабиринт — видно только то, что рядом'],
    ['Level', 'Nivel', 'Уровень'], ['Moves', 'Mutări', 'Ходы'], ['Time', 'Timp', 'Время'], ['Score', 'Scor', 'Очки'], ['Found', 'Găsite', 'Найдено'],
    ['PWR', 'BAT', 'БАТ'],
    ['Level # — Complete!', 'Nivelul {1} — Reușit!', 'Уровень {1} пройден!'],
    ['Daily maze — Complete!', 'Labirintul zilei — Reușit!', 'Лабиринт дня пройден!'],
    ['Challenge — Complete!', 'Provocare — Reușită!', 'Вызов пройден!'],
    ['Shortest path', 'Drumul cel mai scurt', 'Кратчайший путь'],
    ['Base score', 'Puncte de bază', 'За прохождение'], ['Time bonus', 'Bonus de timp', 'Бонус за время'], ['Move bonus', 'Bonus de mutări', 'Бонус за ходы'], ['Total gained', 'Total câștigat', 'Всего получено'],
    ['# moves', 'Mutări: {1}', 'Ходов: {1}'],
    ['#s', '{1} s', '{1} с'],
    ['# of 3 stars', '{1} din 3 stele', 'Звёзд: {1} из 3'],
    ['← Try again', '← Încă o dată', '← Ещё раз'],
    ['Challenge a friend', 'Provoacă un prieten', 'Бросить вызов другу'],
    ['Share result', 'Trimite rezultatul', 'Поделиться'],
    ['Next Level →', 'Nivelul următor →', 'Дальше →'],
    ['Play solo levels →', 'Joacă nivelurile →', 'Играть уровни →'],
    ['←→ navigate · Enter activates · Ctrl+Enter = Next Level', '←→ alege · Enter confirmă · Ctrl+Enter = nivelul următor', '←→ выбор · Enter — подтвердить · Ctrl+Enter — дальше'],
    ['Top runs', 'Cele mai bune', 'Лучшие результаты'],
    ['L# · #pts · #mv · #s', 'N{1} · {2} p · {3} mut. · {4} s', 'Ур. {1} · {2} очк. · {3} ход. · {4} с'],
    ['Level # - # pts - # moves - #s', 'Nivel {1} - {2} puncte - {3} mutări - {4} s', 'Уровень {1} - очки: {2} - ходы: {3} - {4} с'],
    ['No runs recorded yet', 'Încă nu ai rezultate', 'Результатов пока нет'],
    ['Inventory', 'Inventar', 'Инвентарь'],
    ['Movement controls', 'Butoane de mișcare', 'Кнопки движения'],
    ['Move up', 'Sus', 'Вверх'], ['Move down', 'Jos', 'Вниз'], ['Move left', 'Stânga', 'Влево'], ['Move right', 'Dreapta', 'Вправо'],
    ['Mystery item', 'Obiect misterios', 'Загадочный предмет'],
    ['A mystery item glows beneath your feet. What do you want to do?', 'Un obiect misterios strălucește sub tine. Ce faci cu el?', 'Под ногами светится загадочный предмет. Что сделаешь?'],
    ['Use it (1)', 'Folosește (1)', 'Применить (1)'], ['Pick up (2)', 'Ia-l (2)', 'Взять (2)'], ['Discard it (3)', 'Aruncă (3)', 'Выбросить (3)'],
    ['Pick up (2) — full', 'Ia-l (2) — plin', 'Взять (2) — полно'],
    ['Pick up (2) — enable Inventory', 'Ia-l (2) — activează inventarul', 'Взять (2) — включи инвентарь'],
    ['Use', 'Folosește', 'Взять в ход'], ['Drop', 'Lasă', 'Бросить'],
    ['Inventory slot #: empty', 'Locul {1}: gol', 'Ячейка {1}: пусто'],
    ['Inventory slot #: mystery item, # moves remaining', 'Locul {1}: obiect misterios, mutări rămase: {2}', 'Ячейка {1}: загадочный предмет, осталось ходов: {2}'],
    ['Use item in slot #', 'Folosește obiectul {1}', 'Использовать предмет {1}'], ['Drop item in slot #', 'Lasă jos obiectul {1}', 'Положить предмет {1}'],
    ['Cold', 'Rece', 'Холодно'], ['Hot', 'Fierbinte', 'Горячо'],
    ['Proximity to exit', 'Cât de aproape e ieșirea', 'Близость к выходу'],
    ['Direction to exit', 'Direcția ieșirii', 'Направление к выходу'],
    ['Exit is here', 'Ieșirea este aici', 'Выход здесь'],
    ['Exit is to the East', 'Ieșirea este la dreapta', 'Выход справа'], ['Exit is to the West', 'Ieșirea este la stânga', 'Выход слева'],
    ['Exit is to the North', 'Ieșirea este sus', 'Выход сверху'], ['Exit is to the South', 'Ieșirea este jos', 'Выход снизу'],
    ['Exit is to the Northeast', 'Ieșirea este în dreapta sus', 'Выход справа сверху'], ['Exit is to the Northwest', 'Ieșirea este în stânga sus', 'Выход слева сверху'],
    ['Exit is to the Southeast', 'Ieșirea este în dreapta jos', 'Выход справа снизу'], ['Exit is to the Southwest', 'Ieșirea este în stânga jos', 'Выход слева снизу'],
    ['Dev Map — full maze', 'Harta de test — tot labirintul', 'Тестовая карта — весь лабиринт'],
    ['New Game', 'Joc nou', 'Новая игра'], ['Restart', 'Reia', 'Заново'], ['Achievements', 'Realizări', 'Достижения'], ['Leaderboard', 'Clasament', 'Рекорды'],
    ['You', 'Tu', 'Ты'], ['Exit (when nearby)', 'Ieșire (când e aproape)', 'Выход (когда рядом)'], ['Wall', 'Perete', 'Стена'],

    // --- Settings ---
    ['Changing difficulty, items or hazards builds a new maze at your current level.', 'Dacă schimbi dificultatea, obiectele sau pericolele, primești un labirint nou la același nivel.', 'Если изменить сложность, предметы или опасности, на том же уровне появится новый лабиринт.'],
    ['Everyone plays this maze with the same rules, so gameplay settings are locked.', 'Toți joacă acest labirint cu aceleași reguli, deci setările de joc sunt blocate.', 'Этот лабиринт все проходят по одним правилам, поэтому настройки игры закрыты.'],
    ['Choose a play style', 'Alege stilul de joc', 'Выбрать стиль игры'],
    ['Difficulty', 'Dificultate', 'Сложность'], ['Easy', 'Ușor', 'Легко'], ['Normal', 'Normal', 'Обычно'], ['Hard', 'Greu', 'Сложно'], ['Expert', 'Expert', 'Эксперт'],
    ['Controls maze size, growth rate, item counts, and how loopy/braided the layout is.', 'Stabilește mărimea labirintului, câte obiecte are și cât de încurcat este.', 'Определяет размер лабиринта, число предметов и запутанность.'],
    ['Go to level', 'Mergi la nivelul', 'Перейти на уровень'], ['Go', 'Mergi', 'Вперёд'],
    ['Jump straight to a level without resetting your score.', 'Sari direct la un nivel fără să pierzi scorul.', 'Перейти на уровень, не теряя очков.'],
    ['Maze size (cells)', 'Mărimea labirintului', 'Размер лабиринта'],
    ['Override the maze size (cells per side). 0 = automatic, based on difficulty and level.', 'Alege mărimea laturii. 0 = automat, după dificultate și nivel.', 'Клеток на сторону. 0 = автоматически, по сложности и уровню.'],
    ['Preview size (kids mode)', 'Cât vezi în jur (mod copii)', 'Размер обзора (для детей)'], ['3×3 (classic)', '3×3 (clasic)', '3×3 (классика)'], ['5×5 (easier)', '5×5 (mai ușor)', '5×5 (легче)'],
    ['Renderer', 'Grafică', 'Графика'], ['Smooth (animated)', 'Fluidă (animată)', 'Плавная (с анимацией)'], ['Classic (grid)', 'Clasică (casete)', 'Классическая (клетки)'],
    ['Theme', 'Temă', 'Тема'], ['LED Green', 'Verde LED', 'Зелёный LED'], ['Amber CRT', 'Chihlimbar', 'Янтарный'], ['Ice Cyan', 'Albastru gheață', 'Ледяной'],
    ['On-screen arrows', 'Săgeți pe ecran', 'Стрелки на экране'], ['Auto (detect device)', 'Automat', 'Автоматически'], ['Always show', 'Mereu vizibile', 'Всегда показывать'], ['Always hide', 'Mereu ascunse', 'Всегда скрывать'],
    ['Character colour', 'Culoarea personajului', 'Цвет персонажа'], ['Amber', 'Chihlimbar', 'Янтарный'], ['Red', 'Roșu', 'Красный'], ['Purple', 'Mov', 'Фиолетовый'], ['White', 'Alb', 'Белый'],
    ['Breadcrumb trail', 'Urme pe drum', 'Следы'], ["Tiles you've already visited stay dimly lit in your view.", 'Casetele pe unde ai trecut rămân ușor luminate.', 'Клетки, где ты уже был, слегка светятся.'],
    ['Compass arrow', 'Busolă', 'Стрелка компаса'], ['A small compass near the heatmap always points toward the exit.', 'O busolă mică arată mereu spre ieșire.', 'Маленький компас всегда указывает на выход.'],
    ['Inventory (pick up items)', 'Inventar (iei obiecte cu tine)', 'Инвентарь (брать предметы)'], ['Choosing "Pick up" on a mystery item stores it instead of leaving it on the map.', 'Când alegi „Ia-l”, păstrezi obiectul pentru mai târziu.', 'Кнопка «Взять» сохраняет предмет на потом.'],
    ['Key & locked shortcut', 'Cheie și scurtătură încuiată', 'Ключ и запертый короткий путь'], ["Adds one extra wall (a 'door') between two cells, plus a key item that opens it.", 'Adaugă o ușă încuiată și cheia care o deschide.', 'Добавляет запертую дверь и ключ к ней.'],
    ['Portals', 'Portaluri', 'Порталы'], ['About half of levels get a linked teleport pair somewhere on the map.', 'Cam jumătate dintre niveluri au două portaluri legate.', 'Примерно на половине уровней есть пара порталов.'],
    ['No traps', 'Fără capcane', 'Без ловушек'], ['Mystery items are always helpful. Great for younger players.', 'Obiectele misterioase te ajută mereu. Perfect pentru cei mici.', 'Загадочные предметы всегда помогают. Отлично для малышей.'],
    ['Patrol hazard', 'Santinela', 'Страж'], ['A wandering enemy roams the maze and sends you back to start if it catches you.', 'Un inamic se plimbă prin labirint și te trimite la început dacă te prinde.', 'По лабиринту бродит враг: поймает — вернёшься в начало.'],
    ['Battery meter', 'Baterie', 'Батарея'], ['A power bar drains each move; at 0% your view shrinks to your own tile until recharged.', 'Bateria scade la fiecare mutare; la 0% vezi doar caseta ta, până o reîncarci.', 'Заряд тратится с каждым ходом; при 0% видно только свою клетку, пока не зарядишь.'],
    ['Movement animation', 'Animație la mișcare', 'Анимация движения'], ['Your tile pulses briefly each time you move.', 'Personajul se animă la fiecare mutare.', 'Персонаж оживает при каждом ходе.'],
    ['Sound effects', 'Sunete', 'Звуки'], ['Short Web Audio beeps for moves, bumps, effects, portals, and wins.', 'Sunete scurte pentru mutări, lovituri, portaluri și victorii.', 'Короткие звуки для ходов, ударов, порталов и побед.'],
    ['Shake & flash effects', 'Efecte de zguduire și lumină', 'Тряска и вспышки'], ['The maze shakes on traps/hazard hits and flashes gold when you reach the exit.', 'Labirintul se zguduie la capcane și strălucește auriu la ieșire.', 'Лабиринт трясётся от ловушек и вспыхивает золотом у выхода.'],
    ['Reduce motion', 'Mai puține animații', 'Меньше анимации'], ['Disables shake, flash, pulse, spin, and radar animations.', 'Oprește zguduirile, luminile și animațiile.', 'Отключает тряску, вспышки и анимацию.'],
    ['Local leaderboard', 'Clasament pe acest dispozitiv', 'Рекорды на этом устройстве'], ['Saves your top runs to this browser and displays them below the controls.', 'Păstrează cele mai bune rezultate în acest browser.', 'Хранит лучшие результаты в этом браузере.'],
    ['Dev map (full maze overview)', 'Harta de test (tot labirintul)', 'Тестовая карта (весь лабиринт)'], ['Shows a small 200x200px overview of the entire maze, revealing the layout, exit, items, and your current viewport - for development/debugging only.', 'Arată tot labirintul într-o hartă mică. Doar pentru testare.', 'Показывает весь лабиринт на маленькой карте. Только для проверки.'],

    // --- Play styles ---
    ['How do you want to play?', 'Cum vrei să joci?', 'Как хочешь играть?'],
    ['Find the golden exit. Move with arrow keys, swipes or the on-screen arrows. The bar turns hot as you get closer.', 'Găsește ieșirea aurie. Mergi cu săgețile sau glisând cu degetul. Când te apropii, bara arată „fierbinte”.', 'Найди золотой выход. Ходи стрелками или свайпами. Чем ближе выход, тем «горячее» шкала.'],
    ['🐣 Explorer', '🐣 Explorator', '🐣 Исследователь'], ['Wide view, an arrow to the exit, no traps. Best for younger players.', 'Vezi mai mult, ai o săgeată spre ieșire și nu sunt capcane. Cel mai bun pentru cei mici.', 'Широкий обзор, стрелка к выходу, без ловушек. Лучше всего для малышей.'],
    ['🎮 Classic', '🎮 Clasic', '🎮 Классика'], ['Small view, surprise items, portals.', 'Vezi puțin, găsești surprize și portaluri.', 'Маленький обзор, сюрпризы, порталы.'],
    ['💀 Daredevil', '💀 Curajos', '💀 Смельчак'], ['Big mazes, locked doors, and something hunting you.', 'Labirinturi mari, uși încuiate și ceva care te vânează.', 'Большие лабиринты, запертые двери, и кто-то на тебя охотится.'],
    ['You can change this any time in Settings.', 'Poți schimba oricând din Setări.', 'Это можно изменить в настройках.'],

    // --- Item messages ---
    ['⚡ Speed Boost! -#s', '⚡ Viteză! -{1} s', '⚡ Ускорение! -{1} с'], ['⚡ Speed Boost! -#s & battery +#%', '⚡ Viteză! -{1} s și baterie +{2}%', '⚡ Ускорение! -{1} с и батарея +{2}%'], ['⚡ Speed Boost! +# pts', '⚡ Viteză! +{1} puncte', '⚡ Ускорение! Очки: +{1}'],
    ['👁 Vision Boost! Wider view for # moves', '👁 Vezi mai departe! Mutări: {1}', '👁 Широкий обзор! Ходов: {1}'], ['👁 Vision Boost! 5x5 view for # moves', '👁 Vezi mai departe! Mutări: {1}', '👁 Широкий обзор! Ходов: {1}'],
    ['🐌 Slow Trap! +#s', '🐌 Capcana melcului! +{1} s', '🐌 Ловушка-улитка! +{1} с'], ['🐌 Slow Trap! -# pts', '🐌 Capcana melcului! -{1} puncte', '🐌 Ловушка-улитка! Очки: -{1}'],
    ['💫 Confusion Trap! Vision blocked for # moves', '💫 Confuzie! Nu vezi nimic. Mutări: {1}', '💫 Растерянность! Ничего не видно. Ходов: {1}'], ['💫 Confusion Trap! Blinded for # moves', '💫 Confuzie! Nu vezi nimic. Mutări: {1}', '💫 Растерянность! Ничего не видно. Ходов: {1}'],
    ['🔄 Rotation Trap! Controls flipped for # moves', '🔄 Totul s-a întors cu susul în jos! Mutări: {1}', '🔄 Всё вверх ногами! Ходов: {1}'], ['🔃 Rotation Trap! Controls scrambled for # moves', '🔃 Labirintul s-a rotit! Mutări: {1}', '🔃 Лабиринт повернулся! Ходов: {1}'],
    ['🧭 Compass charm! Direction to exit revealed for 10 seconds', '🧭 Busolă! Vezi direcția ieșirii 10 secunde', '🧭 Компас! 10 секунд видно, где выход'],
    ['👣 Trail charm! Visited tiles glow for # moves', '👣 Urme! Drumul tău strălucește. Mutări: {1}', '👣 Следы! Твой путь светится. Ходов: {1}'],
    ['🌀 A portal pair opened! Step on the glowing tiles to teleport.', '🌀 S-au deschis două portaluri! Calcă pe ele ca să te teleportezi.', '🌀 Открылась пара порталов! Наступи, чтобы перенестись.'], ['🌀 No clear space for a portal right now...', '🌀 Nu e loc de portal acum...', '🌀 Сейчас нет места для портала...'], ['🌀 Portal!', '🌀 Portal!', '🌀 Портал!'],
    ['🧲 The magnet hums, but finds nothing else nearby.', '🧲 Magnetul zumzăie, dar nu găsește nimic.', '🧲 Магнит гудит, но ничего не находит.'], ["🧲 The magnet hums, but there's no room to pull anything closer.", '🧲 Magnetul zumzăie, dar nu e loc lângă tine.', '🧲 Магнит гудит, но рядом нет места.'], ['🧲 Magnet! Pulled a mystery item closer to you.', '🧲 Magnet! A tras un obiect misterios lângă tine.', '🧲 Магнит! Притянул загадочный предмет.'],
    ['📡 Radar ping! Exit direction revealed for 4 seconds', '📡 Radar! Vezi direcția ieșirii 4 secunde', '📡 Радар! 4 секунды видно, где выход'],
    ['⭐ Lucky Star! +# pts', '⭐ Stea norocoasă! +{1} puncte', '⭐ Счастливая звезда! Очки: +{1}'], ['⭐ Star! +# pts', '⭐ O stea! +{1} puncte', '⭐ Звезда! Очки: +{1}'],
    ['🗺 Full map! The whole maze and the exit flicker into view...', '🗺 Harta completă! Labirintul și ieșirea apar o clipă...', '🗺 Полная карта! Лабиринт и выход на миг видны...'], ['🔭 Scout! The layout holds for 3 seconds — but the exit stays dark.', '🔭 Cercetaș! Vezi labirintul 3 secunde, dar nu și ieșirea.', '🔭 Разведчик! 3 секунды виден лабиринт, но не выход.'],
    ['🛡 Sentinel ward! Immune to the patrol for # moves', '🛡 Scut! Santinela nu te poate prinde. Mutări: {1}', '🛡 Щит! Страж тебя не поймает. Ходов: {1}'], ['❄️ Freeze! The patrol is frozen for # moves', '❄️ Îngheț! Santinela stă pe loc. Mutări: {1}', '❄️ Заморозка! Страж застыл. Ходов: {1}'], ['🛡 Your ward absorbed the hit!', '🛡 Scutul te-a apărat!', '🛡 Щит тебя защитил!'],
    ['🔑 Key found! A locked shortcut awaits...', '🔑 Ai găsit cheia! Te așteaptă o scurtătură...', '🔑 Ключ найден! Где-то ждёт короткий путь...'],
    ['🚪 The exit shifted closer to you!', '🚪 Ieșirea s-a apropiat de tine!', '🚪 Выход стал ближе!'], ['🚪 The exit trembled but stayed put.', '🚪 Ieșirea a tremurat, dar a rămas pe loc.', '🚪 Выход дрогнул, но остался на месте.'],
    ['👻 The sentinel caught you! Back to start. -# pts', '👻 Te-a prins santinela! Înapoi la început. -{1} puncte', '👻 Страж поймал тебя! Назад в начало. Очки: -{1}'],
    ['🔋 Battery depleted! Vision offline until recharged.', '🔋 Baterie goală! Nu vezi nimic până o reîncarci.', '🔋 Батарея села! Ничего не видно, пока не зарядишь.'],
    ['Enable Inventory in Settings to pick up items.', 'Activează inventarul din Setări ca să iei obiecte.', 'Включи инвентарь в настройках, чтобы брать предметы.'],
    ['Inventory is full — use or drop an item first.', 'Inventarul e plin. Folosește sau lasă un obiect.', 'Инвентарь полон. Используй или положи что-нибудь.'], ['Inventory full — use or drop an item first.', 'Inventarul e plin. Folosește sau lasă un obiect.', 'Инвентарь полон. Используй или положи что-нибудь.'],
    ['Picked up — check your inventory.', 'L-ai luat. E în inventar.', 'Взято. Смотри в инвентаре.'], ['Discarded.', 'Aruncat.', 'Выброшено.'], ['Dropped.', 'Lăsat jos.', 'Положено.'], ['Left for later.', 'Rămâne pentru mai târziu.', 'Оставлено на потом.'],
    ['No clear tile to drop it on right now.', 'Nu e loc unde să-l lași acum.', 'Сейчас некуда положить.'], ['⌛ An item timed out and dropped nearby.', '⌛ Un obiect a expirat și a căzut lângă tine.', '⌛ Время предмета вышло, он упал рядом.'], ['📦 Item dropped nearby.', '📦 Obiectul e lângă tine.', '📦 Предмет лежит рядом.'], ['⌛ A held item expired.', '⌛ Un obiect din inventar a expirat.', '⌛ Время предмета вышло.'],
    ['👁 Vision x#', '👁 Vedere x{1}', '👁 Обзор x{1}'], ['💫 Confused x#', '💫 Confuz x{1}', '💫 Растерян x{1}'], ['🧭 Compass #s', '🧭 Busolă {1} s', '🧭 Компас {1} с'], ['👣 Trail x#', '👣 Urme x{1}', '👣 Следы x{1}'], ['🛡 Warded x#', '🛡 Scut x{1}', '🛡 Щит x{1}'], ['❄️ Frozen x#', '❄️ Înghețat x{1}', '❄️ Заморозка x{1}'], ['🔄 Rotated #° x#', '🔄 Rotit {1}° x{2}', '🔄 Поворот {1}° x{2}'], ['🔄 Upside down x#', '🔄 Cu susul în jos x{1}', '🔄 Вверх ногами x{1}'], ['🔑 Key', '🔑 Cheie', '🔑 Ключ'],

    // --- Achievements ---
    ['First Steps', 'Primii pași', 'Первые шаги'], ['Complete your first level.', 'Termină primul nivel.', 'Пройди первый уровень.'],
    ['Speed Runner', 'Fulger', 'Молния'], ['Finish a level in under # seconds.', 'Termină un nivel în mai puțin de {1} de secunde.', 'Пройди уровень быстрее чем за {1} секунд.'],
    ['Collector', 'Colecționar', 'Коллекционер'], ['Find every item in a level.', 'Găsește toate obiectele dintr-un nivel.', 'Найди все предметы на уровне.'],
    ['Survivor', 'Supraviețuitor', 'Выживший'], ['Finish a level after being caught by the patrol.', 'Termină un nivel după ce te-a prins santinela.', 'Пройди уровень после того, как тебя поймал страж.'],
    ['Explorer', 'Explorator', 'Исследователь'], ["Visit at least #% of a level's tiles.", 'Vizitează cel puțin {1}% dintr-un nivel.', 'Обойди не меньше {1}% уровня.'],
    ['Portal Master', 'Maestrul portalurilor', 'Мастер порталов'], ['Use portals # times in total.', 'Folosește portalurile de {1} ori.', 'Пройди через порталы {1} раз.'],
    ['Going Deeper', 'Tot mai adânc', 'Всё глубже'], ['Complete level 5.', 'Termină nivelul 5.', 'Пройди уровень 5.'],
    ['Pathfinder', 'Deschizător de drumuri', 'Следопыт'], ['Earn three stars on a level.', 'Obține trei stele la un nivel.', 'Получи три звезды на уровне.'],
    ['On Fire', 'De neoprit', 'Не остановить'], ['Finish the daily maze # days in a row.', 'Termină labirintul zilei {1} zile la rând.', 'Проходи лабиринт дня {1} дня подряд.'],
    ['??? - Locked achievement', '??? - Realizare ascunsă', '??? - Тайное достижение'],

    // --- Daily, challenge, sharing ---
    ['everyone gets this one', 'același pentru toți', 'один для всех'],
    ['Challenge: beat # moves in #s', 'Provocare: mai puțin de {1} mutări, {2} s', 'Вызов: ходов меньше {1}, время {2} с'], ['Challenge maze', 'Labirint-provocare', 'Лабиринт-вызов'],
    ['🔥 Daily streak: #', '🔥 Zile la rând: {1}', '🔥 Дней подряд: {1}'], ['official result: # moves, #s', 'rezultat oficial: {1} mutări, {2} s', 'официальный результат: ходов {1}, {2} с'],
    ['🤝 A perfect tie!', '🤝 Egalitate perfectă!', '🤝 Ничья!'], ['🏆 Challenge beaten! They needed # moves.', '🏆 Ai câștigat! Prietenul a avut {1} mutări.', '🏆 Победа! Другу понадобилось ходов: {1}.'], ['Their record stands: # moves in #s. Try again?', 'Recordul rămâne: {1} mutări în {2} s. Mai încerci?', 'Рекорд устоял: ходов {1} за {2} с. Ещё раз?'],
    ['LED Matrix Maze · Daily {}', 'LED Matrix Maze · Labirintul zilei {1}', 'LED Matrix Maze · Лабиринт дня {1}'],
    ['{} # moves · #s · 🔥#', '{1} {2} mutări · {3} s · 🔥{4}', '{1} Ходов: {2} · {3} с · 🔥{4}'],
    ['I escaped this maze in # moves and #s {}', 'Am ieșit din acest labirint în {1} mutări și {2} s {3}', 'Я выбрался из лабиринта: ходов {1}, {2} с {3}'], ['Can you beat me?', 'Mă poți întrece?', 'Сможешь лучше?'],
    ['Copied!', 'Copiat!', 'Скопировано!'], ['Copy this:', 'Copiază asta:', 'Скопируй это:'],

    // --- Gift ---
    ['Make a secret gift maze', 'Fă un labirint-cadou secret', 'Создай лабиринт-сюрприз'], ['🎁 Secret gift maze', '🎁 Labirint-cadou secret', '🎁 Лабиринт-сюрприз'],
    ['They explore a dark maze. When they escape, the lights come on and the maze spells', 'Persoana explorează un labirint întunecat. Când iese, se aprind luminile și labirintul scrie', 'Человек идёт по тёмному лабиринту. Когда он выйдет, зажжётся свет, и лабиринт сложится в'], ['their name', 'numele ei', 'его имя'], [', with your message.', ', cu mesajul tău.', ' с твоим посланием.'],
    ['Their name', 'Numele persoanei', 'Имя получателя'], ['Your message', 'Mesajul tău', 'Твоё послание'], ['From (optional)', 'De la (opțional)', 'От кого (необязательно)'],
    ['Anna', 'Ana', 'Анна'], ['Happy birthday! You always find the way.', 'La mulți ani! Tu găsești mereu drumul.', 'С днём рождения! Ты всегда находишь путь.'], ['Your name', 'Numele tău', 'Твоё имя'],
    ['Send the gift', 'Trimite cadoul', 'Отправить сюрприз'], ['Copy link', 'Copiază linkul', 'Скопировать ссылку'], ['Print a card', 'Printează o felicitare', 'Распечатать открытку'], ['Try it yourself', 'Încearcă și tu', 'Попробовать самому'],
    ['Your message stays inside the link. We never see or store it.', 'Mesajul rămâne doar în link. Noi nu îl vedem și nu îl păstrăm.', 'Послание хранится только в ссылке. Мы его не видим и не сохраняем.'],
    ['Letters, numbers and ❤ work.', 'Poți folosi litere, cifre și ❤.', 'Можно буквы, цифры и ❤.'], ['Please use letters or numbers for the name.', 'Scrie numele cu litere sau cifre.', 'Напиши имя буквами или цифрами.'], ['Names can have up to # letters, so the maze will show {}.', 'Numele poate avea cel mult {1} litere, deci labirintul va arăta {2}.', 'В имени может быть до {1} букв, поэтому лабиринт покажет {2}.'],
    ['⚠ Test mode: this link only opens on this computer until the game is put online.', '⚠ Mod de test: linkul merge doar pe acest calculator până când jocul e pus online.', '⚠ Тест: ссылка работает только на этом компьютере, пока игра не в интернете.'], ['⚠ This link only opens for people on the same Wi-Fi until the game is put online.', '⚠ Linkul merge doar în același Wi-Fi până când jocul e pus online.', '⚠ Ссылка работает только в той же сети Wi-Fi, пока игра не в интернете.'],
    ['🎁 For {}', '🎁 Pentru {1}', '🎁 Для: {1}'], ['Something is hidden for you in a maze.', 'Ceva e ascuns pentru tine într-un labirint.', 'В лабиринте для тебя кое-что спрятано.'], ['Scan with your phone camera to find it.', 'Scanează cu camera telefonului ca să găsești.', 'Наведи камеру телефона, чтобы найти.'],
    ['🎁 Someone hid something for you. Follow the arrow, find the exit.', '🎁 Cineva a ascuns ceva pentru tine. Urmează săgeata, găsește ieșirea.', '🎁 Кто-то спрятал для тебя сюрприз. Иди по стрелке к выходу.'], ['🎁 {} hid something for you. Follow the arrow, find the exit.', '🎁 {1} a ascuns ceva pentru tine. Urmează săgeata, găsește ieșirea.', '🎁 Тебе сюрприз! От кого: {1}. Иди по стрелке к выходу.'],
    ['🎁 Someone hid something for you in a maze. Can you find it?', '🎁 Cineva a ascuns ceva pentru tine într-un labirint. Găsești?', '🎁 Кто-то спрятал для тебя сюрприз в лабиринте. Найдёшь?'], ['🎁 {} hid something for you in a maze. Can you find it?', '🎁 {1} a ascuns ceva pentru tine într-un labirint. Găsești?', '🎁 В лабиринте спрятан сюрприз для тебя! От кого: {1}. Найдёшь?'],
    ['The maze was you, {}', 'Labirintul erai tu, {1}', 'Лабиринт — это ты, {1}'], ['The maze was me!', 'Labirintul eram eu!', 'Лабиринт — это я!'], ['From {}', 'De la {1}', 'От кого: {1}'],
    ['🎁 Make one for someone', '🎁 Fă unul pentru cineva', '🎁 Сделать такой же'], ['Save picture', 'Salvează imaginea', 'Сохранить картинку'], ['Play again', 'Joacă din nou', 'Ещё раз'], ['More mazes', 'Alte labirinturi', 'Другие лабиринты'],

    // --- Multiplayer ---
    ['LED Matrix Maze — Play together', 'LED Matrix Maze — Jucați împreună', 'LED Matrix Maze — Играть вместе'], ['Same maze, everyone on their own screen', 'Același labirint, fiecare pe ecranul lui', 'Один лабиринт, у каждого свой экран'],
    ['New room', 'Cameră nouă', 'Новая комната'], ['🏁 Race', '🏁 Cursă', '🏁 Гонка'], ['First one out wins', 'Câștigă cine iese primul', 'Кто первый вышел, тот победил'], ['🤝 Team escape', '🤝 Evadare în echipă', '🤝 Побег командой'], ['One runs, others guide', 'Unul merge, ceilalți îl ghidează', 'Один идёт, другие ведут'],
    ['▸ Race options', '▸ Opțiuni pentru cursă', '▸ Настройки гонки'], ['Create a room', 'Creează o cameră', 'Создать комнату'], ['— OR —', '— SAU —', '— ИЛИ —'], ['CODE', 'COD', 'КОД'], ['Join with code', 'Intră cu codul', 'Войти по коду'],
    ['Room code — shout it across the room', 'Codul camerei — strigă-l tare', 'Код комнаты — крикни его всем'], ['Scan to join with a phone camera', 'Scanează cu telefonul ca să intri', 'Наведи камеру телефона, чтобы войти'],
    ['🤝 Team escape: one player runs in the dark, the others see the map and guide them. You swap every round.', '🤝 Evadare în echipă: unul merge prin întuneric, ceilalți văd harta și îl ghidează. Faceți schimb la fiecare rundă.', '🤝 Побег командой: один идёт в темноте, остальные видят карту и подсказывают. Каждый раунд меняетесь.'],
    ['Invite friends', 'Invită prieteni', 'Позвать друзей'], ['Start race', 'Începe', 'Начать'], ['Start', 'Începe', 'Начать'], ['Waiting for the host to start…', 'Așteptăm gazda să înceapă…', 'Ждём, когда ведущий начнёт…'], ['You are the host. Start when everyone is in.', 'Tu ești gazda. Începe când au intrat toți.', 'Ты ведущий. Начинай, когда все вошли.'], ["Big screen for the TV (don't share with players):", 'Ecran mare pentru TV (nu îl da jucătorilor):', 'Большой экран для ТВ (не показывай игрокам):'],
    ['host', 'gazdă', 'ведущий'], ['(you)', '(tu)', '(ты)'], ['Round', 'Runda', 'Раунд'], ['Smooth', 'Fluid', 'Плавно'], ['Classic', 'Clasic', 'Классика'], ['Inv', 'Inv.', 'Инв.'], ['Switch renderer', 'Schimbă grafica', 'Сменить графику'],
    ['🧭 Compass', '🧭 Busolă', '🧭 Компас'], ['🌀 Portals', '🌀 Portaluri', '🌀 Порталы'], ['👾 Patrol', '👾 Santinelă', '👾 Страж'], ['Delivery trap — targets opponents', 'Capcană pentru adversari', 'Ловушка для соперников'],
    ['You are', 'Tu ești', 'Твой цвет:'], ['— find the exit first', '— găsește primul ieșirea', '— найди выход первым'], ['Green', 'Verde', 'зелёный'], ['Cyan', 'Turcoaz', 'голубой'], ['Violet', 'Violet', 'фиолетовый'], ['Gold', 'Auriu', 'золотой'], ['Pink', 'Roz', 'розовый'],
    ["🗺 You see the map, {} can't. Talk, or tap arrows to point the way.", '🗺 Tu vezi harta, {1} nu. Vorbiți sau apasă săgețile ca să arăți drumul.', '🗺 Ты видишь карту, а {1} — нет. Подсказывай голосом или стрелками.'], ['🏃 You run! Listen to your guide. Grab stars, and warn them about the ghost.', '🏃 Tu mergi! Ascultă-ți ghidul. Adună stele și spune-i unde e fantoma.', '🏃 Ты идёшь! Слушай проводника. Собирай звёзды и предупреждай о призраке.'],
    ['🎉 You escaped together!', '🎉 Ați scăpat împreună!', '🎉 Вы выбрались вместе!'], ['The runner left the maze.', 'Cel care mergea a părăsit jocul.', 'Тот, кто шёл, вышел из игры.'], ['Stars', 'Stele', 'Звёзды'], ['Swap roles, play again', 'Schimbați rolurile și jucați iar', 'Поменяться и сыграть ещё'],
    ['🏁 You win!', '🏁 Ai câștigat!', '🏁 Победа!'], ['🏁 No one wins!', '🏁 Nu a câștigat nimeni!', '🏁 Никто не победил!'], ['🏁 {} wins!', '🏁 Câștigă {1}!', '🏁 Победитель: {1}!'], ['{} — # moves', '{1} — mutări: {2}', '{1} — ходов: {2}'], ['# pts', '{1} puncte', 'Очки: {1}'], ['New round', 'Rundă nouă', 'Новый раунд'], ['Waiting for the host to start a new round…', 'Așteptăm gazda să înceapă o rundă nouă…', 'Ждём, когда ведущий начнёт новый раунд…'],
    ['Connecting…', 'Se conectează…', 'Подключаемся…'], ['Connected', 'Conectat', 'Подключено'], ['Reconnecting…', 'Se reconectează…', 'Переподключаемся…'], ['Disconnected — refresh to reconnect', 'Deconectat — reîncarcă pagina', 'Связь потеряна — обнови страницу'], ['You left the game — round forfeited.', 'Ai ieșit din joc și ai pierdut runda.', 'Ты вышел из игры и проиграл раунд.'],
    ['🔄 Rotation Curse! Your view is upside down (from {})', '🔄 Ecran cu susul în jos! De la: {1}', '🔄 Всё вверх ногами! От игрока: {1}'], ['🐌 Slow Curse! -# pts (from {})', '🐌 Blestemul melcului! -{1} puncte. De la: {2}', '🐌 Проклятие улитки! Очки: -{1}. От игрока: {2}'], ['💫 Blind Curse! (from {})', '💫 Nu mai vezi nimic! De la: {1}', '💫 Ничего не видно! От игрока: {1}'],
    ['🔄 Rotation Curse sent to all opponents!', '🔄 Ai întors ecranul tuturor adversarilor!', '🔄 У всех соперников теперь всё вверх ногами!'], ['🐌 Slow Curse sent to all opponents!', '🐌 Ai trimis melcul tuturor adversarilor!', '🐌 Улитка отправлена всем соперникам!'], ['💫 Blind Curse sent to all opponents!', '💫 Ai orbit toți adversarii!', '💫 Все соперники ослеплены!'],
    ['Come play a maze with me! Room {}', 'Hai să jucăm un labirint! Camera {1}', 'Пойдём в лабиринт вместе! Комната {1}'],
    ['Team escape needs at least 2 players.', 'Pentru evadarea în echipă trebuie cel puțin 2 jucători.', 'Для побега командой нужно хотя бы 2 игрока.'], ['Room not found. Check the code.', 'Camera nu există. Verifică codul.', 'Комната не найдена. Проверь код.'], ['Room is full (8 players max).', 'Camera e plină (cel mult 8 jucători).', 'Комната заполнена (до 8 игроков).'], ['Race in progress — join after this round.', 'Jocul e în desfășurare. Intră după această rundă.', 'Игра уже идёт. Заходи после этого раунда.'], ['Session expired — rejoin the room.', 'Sesiunea a expirat. Intră din nou.', 'Сессия истекла. Зайди снова.'], ['Could not resume your session.', 'Nu am putut relua jocul.', 'Не удалось вернуться в игру.'], ['Too many connections from your network.', 'Prea multe conexiuni din rețeaua ta.', 'Слишком много подключений из твоей сети.'], ['Too many rooms created — wait a minute and try again.', 'Prea multe camere create. Încearcă peste un minut.', 'Слишком много комнат. Попробуй через минуту.'], ['Spectator pass required. Ask the host for the big-screen link.', 'Ai nevoie de parola gazdei. Cere linkul pentru ecranul mare.', 'Нужен пропуск. Попроси у ведущего ссылку на большой экран.'],

    // --- Big screen ---
    ['LED Matrix Maze — Big Screen', 'LED Matrix Maze — Ecran mare', 'LED Matrix Maze — Большой экран'], ['Spectator — waiting for a room', 'Spectator — așteptăm o cameră', 'Зритель — ждём комнату'], ['Watch a room', 'Privește o cameră', 'Смотреть комнату'], ['Watch', 'Privește', 'Смотреть'], ['host pass', 'parola gazdei', 'пропуск'], ['Activity', 'Ce se întâmplă', 'События'], ['Past rounds', 'Runde trecute', 'Прошлые раунды'],
    ['Waiting for the race to start', 'Așteptăm startul', 'Ждём старта'], ['Round # — live', 'Runda {1} — în direct', 'Раунд {1} — идёт игра'], ['Round # — finished', 'Runda {1} — încheiată', 'Раунд {1} — окончен'], ['Round # — race to the exit!', 'Runda {1} — fugiți spre ieșire!', 'Раунд {1} — все к выходу!'],
    ['No one wins!', 'Nu a câștigat nimeni!', 'Никто не победил!'], ['🏁 No one — {} moves', '🏁 Nimeni', '🏁 Никто'], ['{} wins!', 'Câștigă {1}!', 'Победитель: {1}!'], ['# pts · # mv', '{1} puncte · {2} mutări', 'Очки: {1} · ходы: {2}'],
    ['🏁 {} ({}) wins round #!', '🏁 {1} ({2t}) câștigă runda {3}!', '🏁 Раунд {3}, победитель: {1} ({2t})!'], ['{} left the game — forfeited', '{1} a ieșit din joc', '{1}: выход из игры'], ['{} lost connection — forfeited', '{1} a pierdut conexiunea', '{1}: связь потеряна'],
    ['{} found a {}!', '{1} a găsit: {2t}!', '{1}, находка: {2t}!'], ['{} triggered a {}!', '{1} a pățit-o: {2t}!', '{1}, ловушка: {2t}!'], ['{} used a {}!', '{1} a folosit: {2t}!', '{1}, в ход пошло: {2t}!'],
    ['Speed Boost', 'Viteză', 'Ускорение'], ['Confusion Trap', 'Confuzie', 'Растерянность'], ['Slow Trap', 'Capcana melcului', 'Ловушка-улитка'], ['Rotation Curse', 'Ecran întors', 'Всё вверх ногами'], ['Slow Curse', 'Blestemul melcului', 'Проклятие улитки'], ['Blind Curse', 'Orbire', 'Слепота'],

    // --- Feedback ---
    ['Feedback', 'Părerea ta', 'Отзыв'], ['Send feedback', 'Trimite părerea ta', 'Отправить отзыв'], ['Send Feedback', 'Trimite părerea ta', 'Отправить отзыв'], ['Close', 'Închide', 'Закрыть'], ['Send', 'Trimite', 'Отправить'],
    ["What's on your mind? Bug reports, suggestions, anything...", 'Ce părere ai? Probleme, idei, orice...', 'Что думаешь? Ошибки, идеи, что угодно...'], ['Please enter some feedback.', 'Scrie ceva mai întâi.', 'Сначала напиши что-нибудь.'], ['Sending...', 'Se trimite...', 'Отправляем...'], ['Thanks for your feedback!', 'Mulțumim!', 'Спасибо!'], ['Too many submissions — try again later.', 'Prea multe mesaje. Încearcă mai târziu.', 'Слишком много сообщений. Попробуй позже.'], ['Could not send — try again later.', 'Nu s-a trimis. Încearcă mai târziu.', 'Не отправилось. Попробуй позже.'],
  ];

  const LANGS = { en: 'English', ro: 'Română', ru: 'Русский' };
  const exact = new Map(), patterns = [];
  for (const [en, ro, ru] of TEXT) {
    const to = { ro, ru };
    if (!/#|\{\}/.test(en)) { exact.set(en, to); continue; }
    const source = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\\\}/g, '(.+?)').replace(/#/g, '(\\d+)');
    patterns.push([new RegExp(`^${source}$`, 'su'), to]);
  }

  /** Translation of one piece of text, or null when there is none. */
  function find(text, lang) {
    const hit = exact.get(text);
    if (hit) return hit[lang];
    for (const [re, to] of patterns) {
      const m = re.exec(text);
      if (m) return to[lang].replace(/\{(\d)(t?)\}/g, (_, n, t) => (t ? translate(m[n], lang) : m[n]));
    }
    return null;
  }

  /** Translates text, trying it whole first and then line by line / part by part. */
  function translate(text, lang) {
    if (lang === 'en') return text;
    const whole = find(text.replace(/\s+/g, ' '), lang);
    if (whole !== null) return whole;
    for (const sep of ['\n', '   ', ' · ', ' - ']) {
      if (text.includes(sep)) return text.split(sep).map((part) => translate(part, lang)).join(sep);
    }
    // "🏆 ⚡ Speed Runner": keep a leading emoji, translate the rest.
    const icon = /^(\p{Extended_Pictographic}\uFE0F?)\s+(.+)$/su.exec(text);
    if (icon) return `${icon[1]} ${translate(icon[2], lang)}`;
    const label = /^Achievement: (.+)$/s.exec(text);
    return label ? `${{ ro: 'Realizare', ru: 'Достижение' }[lang]}: ${translate(label[1], lang)}` : text;
  }

  let lang = null;
  try { lang = localStorage.getItem('ledMazeLang'); } catch { /* storage blocked */ }
  if (!Object.hasOwn(LANGS, lang || '')) {
    lang = (navigator.languages || []).map((l) => l.slice(0, 2).toLowerCase()).find((l) => Object.hasOwn(LANGS, l)) || 'en';
  }

  function setLang(next) {
    try { localStorage.setItem('ledMazeLang', next); } catch { /* applies until reload */ }
    location.reload();
  }

  window.tr = (text) => translate(text, lang);
  window.mazeI18n = { LANGS, lang, setLang, translate };
  document.documentElement.lang = lang;
  if (lang === 'en') return;

  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const skip = (el) => !el || el.closest('script, style, textarea, [translate="no"]');
  function translateNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.data.trim();
      if (!/\p{L}/u.test(text) || skip(node.parentElement)) return;
      const out = translate(text, lang);
      if (out !== text) node.data = node.data.replace(text, () => out);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      for (const attr of ATTRS) translateAttr(node, attr);
      node.childNodes.forEach(translateNode);
    }
  }
  function translateAttr(el, attr) {
    const value = el.getAttribute(attr);
    if (!value || el.closest('[translate="no"]')) return;
    const out = translate(value, lang);
    if (out !== value) el.setAttribute(attr, out);
  }
  // Runs before the browser paints, so English never flashes up. Translating a
  // translation finds no match, so our own edits don't loop.
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach(translateNode);
      else if (r.type === 'characterData') translateNode(r.target);
      else translateAttr(r.target, r.attributeName);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
})();
