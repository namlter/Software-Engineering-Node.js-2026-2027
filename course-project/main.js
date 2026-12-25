const axios = require('axios')
const cheerio = require('cheerio');
const HOST  = 'https://www.chitai-gorod.ru';
const ROUTE = '/catalog/books/';
const PAGES = [1, 2, 3, 4, 5];
const OUTPUT_PATH = './data/books.json';
const SORTED_PATH = './data/books-sorted.json';
const FILTERED_PATH = './data/books-filtered.json';
const CSV_PATH    = './data/books.csv';


const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// "399 ₽" -> 399
const toNumber = (text) => {
    let str = String(text).split(' ').join('').split('₽').join('');
    return str ? +str.split(',').join('.') : null;
}

// "Рейтинг: 4.41" -> 4.41
const toRating = (text) => {
    let str = String(text).split(':').pop().trim();
    return str ? +str : null;
}

// "6,7 тыс." -> 6700
const toReviews = (text) => {
    let str = String(text);
    let digits = str.split('').filter((c) => '0123456789,'.indexOf(c) > -1);
    let num = +digits.join('').split(',').join('.');
    if (!num) return null; // отзывов пока нет
    return str.indexOf('тыс') > -1 ? Math.round(num * 1000) : num;
}

const getHTML = async (url) => {
    const response = await axios.get(url); // ждём ответа
    return response.data; // возвращаем html
}

const getData = (html) => {
    const $ = cheerio.load(html);
    const books = [];
    $('.product-card-base').each((_, elm) => {
        let card  = $(elm);
        let title = card.find('.product-card-base__title').text().trim();
        if (!title) return; // карточка без названия нам не нужна
        let author  = card.find('.product-card-base__subtitle')
            .text().trim();
        let binding = card.find('.product-card-base__binding')
            .text().trim();
        let price   = card.find('.product-card-base__price-value').text();
        let old     = card.find('.product-card-base__old-price').text();
        let rating  = card.find('.product-card-base__stars').attr('title');
        let reviews = card.find('.product-card-base__reviews').text();
        let status  = card.find('.product-card-actions__main').text();
        let currBook = {
            title,
            author,
            binding,
            price: { current: toNumber(price), old: toNumber(old) },
            rating: {
                value: toRating(rating),
                reviews: toReviews(reviews)
            },
            inStock: status.indexOf('Предзаказ') === -1
        }
        books.push(currBook);
    });
    return books;
}

// сортировка по возрастанию цены
const sortByPrice = (arr) =>
    arr.slice().sort((a, b) => a.price.current - b.price.current);

// фильтрация: книги дешевле maxPrice рублей
const filterByPrice = (arr, maxPrice) => arr.filter(item =>
    item.price.current && item.price.current <= maxPrice);

const saveToJson = (arr, filePath) => {
    let jsonStr = JSON.stringify(arr, null, 2);
    require('fs').writeFileSync(filePath, jsonStr, 'utf8');
    console.log(`сохранено объектов - ${arr.length}`);
    console.log(`в файл - ${filePath}`);
}

const saveToCsv = (arr, filePath) => {
    let lines = arr.map(item => [item.title, item.author,
        item.price.current, item.rating.value].join(';'));
    let csv = 'title;author;price;rating\n' + lines.join('\n');
    require('fs').writeFileSync(filePath, csv, 'utf8');
    console.log(`сохранено строк - ${arr.length}`);
    console.log(`в файл - ${filePath}`);
}

(async () => {
    require('fs').mkdirSync('./data', { recursive: true });
    let all = [];
    for (let page of PAGES) {
        let url  = `${HOST}${ROUTE}?page=${page}`; // URL с пагинацией
        let html = await getHTML(url);             // не забывайте про await
        let objs = getData(html);
        console.log(`страница ${page}: карточек - ${objs.length}`);
        all = all.concat(objs);                    // сводим всё в массив
        await sleep(2000);                         // пауза между запросами
    }
    console.log(`всего объектов - ${all.length}`);
    saveToJson(all, OUTPUT_PATH);
    saveToCsv(all, CSV_PATH);

    let sorted = sortByPrice(all);                 // сортировка по цене
    let cheap  = filterByPrice(all, 500);          // фильтрация по цене
    console.log(`дешевле 500 руб. - ${cheap.length}`);
    saveToJson(sorted, SORTED_PATH);
    saveToJson(cheap, FILTERED_PATH);
})();

/*
функционал библиотеки cheerio читать тут самостоятельно:
https://cheerio.js.org/
https://github.com/cheeriojs/cheerio/
*/
