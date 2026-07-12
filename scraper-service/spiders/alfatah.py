"""
PennyWise Scraper — Al Fatah Spider
Scrapes product listings from Al Fatah Pakistan.
"""

import re
from typing import List
from urllib.parse import quote_plus

from bs4 import BeautifulSoup

from spiders.base import BaseSpider, ScrapedProduct


class AlFatahSpider(BaseSpider):
    platform_name = "Al Fatah"
    base_url = "https://www.alfatah.pk"

    def _build_search_url(self, query: str) -> str:
        return f"{self.base_url}/search?type=product&q={quote_plus(query)}"

    def _parse_price(self, price_str: str) -> float:
        """Parse price string to float."""
        if not price_str:
            return 0.0
        cleaned = re.sub(r'[^\d.]', '', price_str.replace(',', ''))
        try:
            return float(cleaned)
        except (ValueError, TypeError):
            return 0.0

    async def search(self, product_name: str) -> List[ScrapedProduct]:
        url = self._build_search_url(product_name)
        html = await self._fetch(url)

        if not html:
            return []

        products = []
        soup = BeautifulSoup(html, 'lxml')

        product_cards = soup.select('.grid-view-item, .product-card, .grid__item')

        for card in product_cards[:self.max_results]:
            try:
                name_el = card.select_one('.grid-view-item__title, .product-card__title')
                name = name_el.get_text(strip=True) if name_el else ''

                price_el = card.select_one('.price-item--sale, .price-item--regular')
                price_text = price_el.get_text(strip=True) if price_el else '0'
                price = self._parse_price(price_text)

                link_el = card.select_one('a.grid-view-item__link, a.product-card__link')
                product_url = link_el.get('href', '') if link_el else ''
                if product_url and not product_url.startswith('http'):
                    product_url = f"{self.base_url}{product_url}"

                img_el = card.select_one('img.grid-view-item__image')
                image_url = None
                if img_el:
                    image_url = img_el.get('src') or img_el.get('data-src') or ''
                    if image_url.startswith('//'):
                        image_url = f"https:{image_url}"

                in_stock = True
                out_of_stock_el = card.select_one('.price--sold-out')
                if out_of_stock_el:
                    in_stock = False

                if name and price > 0:
                    products.append(ScrapedProduct(
                        platform=self.platform_name,
                        product_name=name.strip(),
                        price=price,
                        url=product_url,
                        in_stock=in_stock,
                        image_url=image_url,
                    ))
            except Exception:
                continue

        return products
