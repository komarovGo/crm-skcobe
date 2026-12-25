<?php
if (!defined('KP_INNER')) {
    http_response_code(404);
    exit;
}

function kp_asset($path) {
    $file = dirname(__DIR__) . '/' . $path;
    $version = is_file($file) ? filemtime($file) : 1;
    return htmlspecialchars($path, ENT_QUOTES, 'UTF-8') . '?v=' . $version;
}
?>
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <title>Коммерческое предложение — СК КУБ</title>
  <link rel="icon" href="assets/img/logo.png">
  <link rel="stylesheet" href="<?php echo kp_asset('css/app.css'); ?>">
</head>
<body>
  <div id="app">
    <header class="top">
      <img src="assets/img/logo.png" alt="СК КУБ">
      <div class="top__text">
        <p class="top__title" id="doc-title">Коммерческое предложение</p>
        <p class="top__note" id="doc-note">Форма для менеджера. PDF собирается в браузере и скачивается на компьютер.</p>
      </div>
    </header>

    <div class="layout">
      <aside class="saved" aria-label="Сохранённые КП">
        <h2 id="saved-title">Сохранённые</h2>
        <p class="help" id="saved-help">Имя, проект, сумма, город и откуда пришёл клиент. Нажмите карточку, чтобы открыть. Потяните, чтобы поменять порядок.</p>
        <div id="saved-list"></div>
        <p id="saved-empty" class="help">Пока ничего не сохранено.</p>
        <p id="saved-error" class="error" hidden></p>
        <div class="saved__bar">
          <button class="btn" id="open-archive" type="button" aria-pressed="false">Архив (0)</button>
          <button class="btn" id="open-history" type="button">История создания КП</button>
        </div>
      </aside>

      <form id="kp-form" autocomplete="off" novalidate>
        <section class="card brief" id="opened-brief" hidden aria-label="Открытое сохранённое"></section>
        <section class="card">
          <h2>Клиент</h2>
          <div class="grid-2">
            <label>Менеджер <span class="req">*</span>
              <select id="manager" required></select>
            </label>
            <label>Дата
              <input id="date" type="date" required>
            </label>
          </div>
          <label>Имя клиента <span class="req">*</span>
            <input id="client" type="text" placeholder="Светлана" required>
          </label>
          <label>Телефон клиента
            <input id="client-phone" type="tel" inputmode="tel" autocomplete="off" spellcheck="false" maxlength="32" placeholder="+7 911 000-00-00">
          </label>
          <p class="help">Номер виден только после входа. В PDF он не печатается, а в файле КП хранится зашифрованным.</p>
        </section>

        <section class="card">
          <h2>Место строительства</h2>
          <p class="help">Считаем дорогу от Пестово. Первые 500 км бесплатно, каждый следующий — 190 ₽. Сумму в КП можно заменить своей.</p>
          <label>Откуда
            <input id="from" type="text" readonly>
          </label>
          <div class="search-wrap">
            <label for="place">Куда</label>
            <div class="search">
              <input id="place" type="text" placeholder="Великий Новгород, д. Зарелье" autocomplete="off">
              <button class="btn" id="place-search" type="button">Найти</button>
            </div>
            <ul id="suggest" class="suggest" hidden></ul>
          </div>
          <div id="map" class="map" role="application" aria-label="Карта доставки"></div>
          <p id="map-hint" class="help"></p>
          <div class="grid-2">
            <label>Расстояние, км
              <input id="km" inputmode="numeric" placeholder="0">
            </label>
            <label>Сумма доставки в КП, ₽
              <input id="delivery-sum" inputmode="numeric" placeholder="0 — бесплатно">
            </label>
          </div>
          <div id="delivery-box" class="delivery-box">Укажите адрес или километраж</div>
          <button class="btn" id="delivery-reset" type="button">Подставить расчёт</button>
        </section>

        <section class="card">
          <h2>Параметры проекта</h2>
          <label>Название проекта
            <input id="project-name" type="text" placeholder="Каркасный дом — «КД — 031»">
          </label>
          <label>Ссылка на проект
            <input id="project-url" type="url" placeholder="https://sk-cobe.ru/">
          </label>
          <div class="grid-3 price-fields">
            <label>Цена проекта, ₽
              <input id="project-price" inputmode="numeric" placeholder="3680000">
            </label>
            <label>Доп. скидка, %
              <input id="extra-discount" inputmode="decimal" placeholder="5">
            </label>
            <label>Комментарий к цене
              <input id="price-note" type="text" placeholder="Утепление 200 мм — стены, 250 мм — полы и кровля">
            </label>
          </div>
          <p class="help">Скидка считается от цены проекта. В смете справа и в PDF она печатается отдельной строкой сразу после стоимости проекта, итог уменьшается на эту сумму.</p>
          <fieldset class="choices-wrap">
            <legend>Комплектация</legend>
            <div class="choices">
              <label><input type="radio" name="contour" value="cold"> Холодный контур</label>
              <label><input type="radio" name="contour" value="warm" checked> Тёплый контур</label>
              <label><input type="radio" name="contour" value="turnkey"> Под ключ</label>
            </div>
          </fieldset>
          <div id="turnkey-block" hidden>
            <p class="help">Эти работы входят в итоговую смету. Стоимость не подставляется: серый текст в поле — пример, как заполнять. Можно добавить сколько угодно позиций.</p>
            <div id="turnkey-list"></div>
            <button class="btn" id="add-turnkey" type="button">Добавить работу</button>
          </div>
          <div class="grid-3">
            <label>Общая площадь
              <span class="unit"><input id="area" inputmode="decimal" placeholder="89"><span>м²</span></span>
            </label>
            <label>Этажность
              <input id="floors" inputmode="numeric" placeholder="1">
            </label>
            <label>Длина × ширина
              <span class="pair">
                <input id="length" inputmode="decimal" placeholder="12" aria-label="Длина, м">
                <span>×</span>
                <input id="width" inputmode="decimal" placeholder="8,2" aria-label="Ширина, м">
                <span>м</span>
              </span>
            </label>
          </div>
        </section>

        <section class="card">
          <h2>Дополнительные работы</h2>
          <p class="help">Потяните строку за метку слева: в PDF позиции идут в том же порядке. Скидка в процентах считается от стоимости этой позиции и печатается в PDF. Без галочки «В итог» работа только для ознакомления и в сумму не входит.</p>
          <div id="extras-list"></div>
          <button class="btn" id="add-extra" type="button">Добавить позицию</button>
        </section>

        <section class="card">
          <h2>Бытовка для строителей</h2>
          <label class="checkline">
            <input id="cabin-on" type="checkbox">
            <span>Нужна бытовка</span>
          </label>
          <div class="cabin">
            <label>Стоимость, ₽
              <input id="cabin-price" inputmode="numeric" disabled>
            </label>
            <button class="btn" id="cabin-edit" type="button" disabled>Изменить</button>
          </div>
          <p class="help">По умолчанию 25 000 ₽. Поле суммы открывается кнопкой «Изменить», и только если бытовка отмечена.</p>
        </section>

        <section class="card">
          <h2>Изображения</h2>
          <p class="help">Картинки попадают только в PDF.</p>
          <div class="upload">
            <div class="upload__head">
              <strong>Главная картинка проекта</strong>
              <button class="btn" id="hero-btn" type="button">Выбрать</button>
            </div>
            <div id="hero-preview" class="thumbs"></div>
          </div>
          <div class="upload">
            <div class="upload__head">
              <strong>Планировка</strong>
              <button class="btn" id="plans-btn" type="button">Добавить</button>
            </div>
            <div id="plans-preview" class="thumbs"></div>
          </div>
          <div class="upload">
            <div class="upload__head">
              <strong>Фотографии проекта</strong>
              <button class="btn" id="photos-btn" type="button">Добавить</button>
            </div>
            <p class="help">Обычно 4–10 фотографий. Можно выбрать несколько сразу или добавлять по одной.</p>
            <div id="photos-preview" class="thumbs"></div>
          </div>
          <input id="hero-input" type="file" accept="image/*" hidden>
          <input id="plans-input" type="file" accept="image/*" multiple hidden>
          <input id="photos-input" type="file" accept="image/*" multiple hidden>
        </section>
      </form>

      <aside class="summary">
        <h2>Смета</h2>
        <p id="summary-place" class="summary__place" hidden></p>
        <dl id="summary-lines"></dl>
        <p class="summary__total"><span>Итого</span><strong id="summary-total">—</strong></p>
        <div class="summary__actions">
          <button class="btn btn-primary" id="submit" type="submit" form="kp-form">Сформировать PDF</button>
          <button class="btn" id="save-fav" type="button">В сохранённые</button>
        </div>
        <button class="btn" id="new-kp" type="button" hidden>Создать новое КП</button>
        <p id="fav-current" class="help fav-current" hidden></p>
        <p id="form-error" class="error" hidden></p>
      </aside>
    </div>
  </div>

  <div id="fav-modal" class="modal" hidden>
    <form id="fav-form" class="modal__card">
      <h2 id="fav-title">Добавить в сохранённые</h2>
      <p id="fav-help" class="help">Сохранится текущая форма: поля и картинки. Комментарий и ссылки откроются над блоком «Клиент».</p>
      <label>Комментарий
        <textarea id="fav-comment" rows="4" placeholder="Например: Авито, хочет тёплый контур, перезвонить в пятницу"></textarea>
      </label>
      <label>Ссылка на источник
        <input id="fav-source" type="url" inputmode="url" placeholder="https://">
      </label>
      <p id="fav-error" class="error" hidden></p>
      <div class="modal__actions">
        <button class="btn" id="fav-cancel" type="button">Отмена</button>
        <button class="btn" id="fav-copy" type="button" hidden>Как новое</button>
        <button class="btn btn-primary" id="fav-submit" type="submit">Сохранить</button>
      </div>
    </form>
  </div>

  <div id="history-modal" class="modal" hidden>
    <div class="modal__card modal__card--wide">
      <h2>История создания КП</h2>
      <p class="help">Сюда попадают КП, которые сформировали, но не добавили в сохранённые. Они хранятся 30 дней, затем удаляются. Нажмите карточку, чтобы вернуться к ней.</p>
      <div id="history-list" class="history-list"></div>
      <p id="history-empty" class="help" hidden>Пока пусто. История появится после «Сформировать PDF», если КП не было в сохранённых.</p>
      <p id="history-error" class="error" hidden></p>
      <div class="modal__actions">
        <button class="btn" id="history-close" type="button">Закрыть</button>
      </div>
    </div>
  </div>

  <script src="<?php echo kp_asset('js/vendor/pdfmake.min.js'); ?>"></script>
  <script src="<?php echo kp_asset('js/vfs_fonts.js'); ?>"></script>
  <script src="<?php echo kp_asset('js/config.js'); ?>"></script>
  <script src="<?php echo kp_asset('js/proposal.js'); ?>"></script>
  <script src="<?php echo kp_asset('js/form.js'); ?>"></script>
  <script src="<?php echo kp_asset('js/favorites.js'); ?>"></script>
  <script src="<?php echo kp_asset('js/history.js'); ?>"></script>
</body>
</html>
