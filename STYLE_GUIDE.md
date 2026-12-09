\# **Atelier Crumb — UI & Frontend Style Guide**



This guide defines the shared visual system, HTML5 page structure, layout templates, and class conventions for our bakery ordering system. All frontend screens use `.html` files paired with shared CSS in `assets/css/style.css` and page-specific JavaScript in `assets/js/`.



\---



**1. Tech \& File Rules**

* **Frontend pages**: Use `.html` files (`index.html`, `cart.html`, `receipt.html`, `login.html`, `register.html`, `member_dashboard.html`, `admin_dashboard.html`, `admin_manage.html`). Do not use server-side PHP includes inside frontend pages.
* **Shared stylesheet**: Load `assets/css/style.css` after Bootstrap 5 CSS so shared tokens, buttons, cards, badges, and pills stay consistent across all screens.
* **Bootstrap 5 scope**: Use Bootstrap 5 for responsive grid (`container`, `row`, `col-*`), collapse/modals, and spacing utilities. Rely on `assets/css/style.css` for brand colors, typography, cards, buttons, and status indicators rather than writing custom per-page color overrides.
* **Shared DOM hooks**: Keep shared navbar IDs intact when pasting the customer navbar (`#globalSearchInput`, `#navCartCount`) so search and cart counter scripts work across pages.



REFER TO TEMPLATES FOLDER FOR THE **HEADER**, **FOOTER** AND **ADMIN_SIDEBAR** CODE



\---



**2. Standard HTML5 Page Shell**

Every `.html` screen should follow this base structure and load Google Fonts, Bootstrap 5, and `assets/css/style.css`:



```html

<!DOCTYPE html>
<html lang="en">
<head>
 <meta charset="UTF-8">
 <meta name="viewport" content="width=device-width, initial-scale=1.0">
 <title>Atelier Crumb | Artisan Bakery</title>
 <link rel="preconnect" href="[https://fonts.googleapis.com](https://fonts.googleapis.com)">
 <link rel="preconnect" href="[https://fonts.gstatic.com](https://fonts.gstatic.com)" crossorigin>
 <link href="[https://fonts.googleapis.com/css2?family=Fraunces:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap](https://fonts.googleapis.com/css2?family=Fraunces:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap)" rel="stylesheet">
 <link href="[https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css](https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css)" rel="stylesheet">
 <link rel="stylesheet" href="assets/css/style.css">
</head>
<body>


 <!-- Paste Customer Navbar or Admin Sidebar + Main Wrapper here -->


 <!-- Paste Customer Footer here -->


 <script src="[https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js](https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js)"></script>
</body>
</html>

```
