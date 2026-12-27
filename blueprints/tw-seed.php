<?php
/**
 * 台灣示範商店資料（全部虛構）。由 scripts/build.sh 在打包時執行一次。
 */
define('WP_ADMIN', true);
require '/wordpress/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/admin.php';
wp_set_current_user(1);

// 網站
update_option('blogname', '府城選物（示範商店）');
update_option('blogdescription', '台南好味道，用 RY Tools × WooCommerce 開店');
update_option('timezone_string', 'Asia/Taipei');
update_option('date_format', 'Y-m-d');
update_option('time_format', 'H:i');
update_option('blog_public', '0');

// WooCommerce：台灣、新台幣零小數、略過設定精靈
foreach ([
    'woocommerce_default_country' => 'TW',
    'woocommerce_store_address' => '示範路 1 號',
    'woocommerce_store_city' => '台北市',
    'woocommerce_store_postcode' => '100',
    'woocommerce_currency' => 'TWD',
    'woocommerce_price_num_decimals' => '0',
    'woocommerce_currency_pos' => 'left',
    'woocommerce_allowed_countries' => 'specific',
    'woocommerce_specific_allowed_countries' => ['TW'],
    'woocommerce_coming_soon' => 'no',
    'woocommerce_enable_guest_checkout' => 'yes',
    'woocommerce_allow_tracking' => 'no',
    'woocommerce_show_marketplace_suggestions' => 'no',
    'woocommerce_task_list_hidden' => 'yes',
    'woocommerce_onboarding_profile' => ['skipped' => true, 'completed' => true],
] as $name => $value) {
    update_option($name, $value);
}
delete_transient('_wc_activation_redirect');

// 頁面：RY Tools 未註冊區塊結帳支援，因此用傳統短代碼版購物車與結帳
WC_Install::create_pages();
foreach (['cart' => ['購物車', '[woocommerce_cart]'], 'checkout' => ['結帳', '[woocommerce_checkout]']] as $key => [$title, $code]) {
    wp_update_post(['ID' => wc_get_page_id($key), 'post_title' => $title, 'post_content' => "<!-- wp:shortcode -->\n$code\n<!-- /wp:shortcode -->"]);
}
wp_update_post(['ID' => wc_get_page_id('shop'), 'post_title' => '商店']);
wp_update_post(['ID' => wc_get_page_id('myaccount'), 'post_title' => '我的帳號']);
update_option('show_on_front', 'page');
update_option('page_on_front', wc_get_page_id('shop'));

// 商品：台南各區特產（品名為產地與品項，不使用真實品牌；價格虛構）
$catalog = [
    '台南伴手禮' => [
        ['關廟土鳳梨酥禮盒 10 入', 'TN-CAKE-01', 420, '以關廟鳳梨為主題，酸甜內餡配奶香酥皮。', '0.6'],
        ['府城椪餅 6 入', 'TN-CAKE-02', 240, '外皮膨起、內層黑糖，台南傳統的坐月子點心。', '0.4'],
        ['安平蝦餅 3 包', 'TN-SNACK-01', 270, '安平老街常見的酥脆零嘴。', '0.3'],
        ['安平古早味蜜餞組', 'TN-SNACK-02', 320, '芒果青、楊桃、李子三種口味。', '0.5'],
        ['安平化核李蜜餞 2 包', 'TN-SNACK-03', 200, '酸甜回甘的李子蜜餞，越嚼越順口。', '0.4'],
        ['府城雞蛋布丁 4 入', 'TN-PUDDING-01', 220, '滑嫩雞蛋布丁配焦糖，阿伯指定要有。', '0.6'],
    ],
    '產地農產' => [
        ['玉井愛文芒果乾 3 包', 'TN-FRUIT-01', 450, '芒果之鄉玉井，果香濃郁有嚼勁。', '0.4'],
        ['麻豆文旦禮盒 5 斤', 'TN-FRUIT-02', 680, '中秋應景的麻豆代表水果。', '3.2'],
        ['東山龍眼乾 300g', 'TN-FRUIT-03', 380, '東山傳統柴焙風味，適合泡茶煮粥。', '0.4'],
        ['白河蓮子 300g', 'TN-FARM-01', 360, '蓮鄉白河，煮湯、甜品都合適。', '0.4'],
        ['後壁好米 2kg', 'TN-FARM-02', 260, '來自嘉南平原的米倉後壁。', '2.1'],
    ],
    '廚房常備' => [
        ['關廟日曬麵 6 包', 'TN-NOODLE-01', 330, '日曬製成的寬麵條，乾拌煮湯皆宜。', '1.8'],
        ['台南虱目魚鬆 2 罐', 'TN-FISH-01', 400, '台南人的家常味，配粥夾吐司。', '0.5'],
        ['西港胡麻油 500ml', 'TN-OIL-01', 520, '胡麻產地西港，麻油雞與涼拌都香。', '0.9'],
        ['七股日曬海鹽 3 包', 'TN-SALT-01', 180, '鹽田風土的粗粒海鹽。', '0.9'],
    ],
    '生活與咖啡' => [
        ['東山咖啡豆 半磅', 'TN-COFFEE-01', 600, '東山 175 咖啡公路的在地豆。', '0.3'],
        ['府城花布提袋', 'TN-BAG-01', 690, '台灣花布圖樣，日常好搭。', '0.3'],
        ['台南帆布書包', 'TN-BAG-02', 850, '厚實耐用的帆布包款。', '0.7'],
    ],
];
foreach ($catalog as $category => $products) {
    $term = term_exists($category, 'product_cat') ?: wp_insert_term($category, 'product_cat');
    foreach ($products as [$name, $sku, $price, $desc, $weight]) {
        if (wc_get_product_id_by_sku($sku)) {
            continue;
        }
        $p = new WC_Product_Simple();
        $p->set_name($name);
        $p->set_sku($sku);
        $p->set_regular_price((string) $price);
        $p->set_short_description($desc . '（示範商品，非真實販售）');
        $p->set_category_ids([(int) $term['term_id']]);
        $p->set_manage_stock(true);
        $p->set_stock_quantity(50);
        $p->set_weight($weight);
        if (is_file("/product-images/$sku.webp")) {
            // 直接登錄原圖，不產生多種縮圖，減少內容包的檔案數
            $file = wp_upload_bits("$sku.webp", null, file_get_contents("/product-images/$sku.webp"));
            $id = wp_insert_attachment(['post_mime_type' => 'image/webp', 'post_title' => $name, 'post_status' => 'inherit'], $file['file']);
            wp_update_attachment_metadata($id, ['width' => 600, 'height' => 600, 'file' => _wp_relative_upload_path($file['file']), 'sizes' => []]);
            update_post_meta($id, '_wp_attachment_image_alt', $name . '插畫');
            $p->set_image_id($id);
        }
        $p->save();
    }
}
// 買家畫面不顯示管理員工具列
update_user_meta(1, 'show_admin_bar_front', 'false');

// 運送：台灣宅配 100 元、滿 1000 免運
if (!WC_Shipping_Zones::get_zones()) {
    $zone = new WC_Shipping_Zone();
    $zone->set_zone_name('台灣');
    $zone->add_location('TW', 'country');
    $zone->save();
    $flat = $zone->add_shipping_method('flat_rate');
    update_option("woocommerce_flat_rate_{$flat}_settings", ['title' => '宅配', 'tax_status' => 'none', 'cost' => '100']);
    $free = $zone->add_shipping_method('free_shipping');
    update_option("woocommerce_free_shipping_{$free}_settings", ['title' => '滿千免運', 'requires' => 'min_amount', 'min_amount' => '1000']);
}

// 達免運門檻時只留免運，避免客人仍被預選付費宅配
update_option('woocommerce_enable_shipping_calc', 'no');
wp_mkdir_p(WPMU_PLUGIN_DIR);
file_put_contents(WPMU_PLUGIN_DIR . '/tw-shop.php', <<<'PHP'
<?php
/* Plugin Name: 府城選物示範設定 */
add_filter('woocommerce_package_rates', function ($rates) {
    $free = array_filter($rates, fn($rate) => 'free_shipping' === $rate->get_method_id());
    return $free ?: $rates;
}, 100);
// 所有商品列在同一頁
add_filter('loop_shop_per_page', fn() => 24, 100);
// 關掉換頁動畫：佈景主題的 @view-transition 會讓 Chrome 159 在送出訂單時整頁當掉
foreach (['wp_head', 'admin_head'] as $hook) {
    add_action($hook, function () { echo '<style>@view-transition{navigation:none}</style>'; }, 9999);
}
PHP);

// 付款：貨到付款可完整走完；RY Tools 綠界模組開啟，預設為測試模式（後台仍可改），不含任何金鑰
update_option('woocommerce_cod_settings', ['enabled' => 'yes', 'title' => '貨到付款', 'description' => '收到商品時再付款。', 'instructions' => '收到商品時再付款。', 'enable_for_methods' => [], 'enable_for_virtual' => 'yes']);
update_option('RY_WT_enabled_ecpay_gateway', 'yes');
update_option('RY_WT_ecpay_gateway_apiinfo', ['testmode' => 'yes']);

// 台灣填寫習慣：姓在前、郵遞區號與縣市在前、不顯示國家欄（皆為 RY Tools 內建選項）
update_option('RY_WT_last_name_first', 'yes');
update_option('RY_WT_address_zip_first', 'yes');
update_option('RY_WT_show_country_select', 'no');
update_option('woocommerce_checkout_privacy_policy_text', '這是示範商店，請勿填寫真實個人資料；關閉分頁後資料就會消失。');
update_option('woocommerce_registration_privacy_policy_text', '這是示範商店，請勿填寫真實個人資料。');

// 清掉預設內容
foreach (get_posts(['post_type' => ['post', 'page'], 'post_status' => 'any', 'numberposts' => -1]) as $post) {
    if (in_array($post->post_name, ['hello-world', 'sample-page'], true)) {
        wp_delete_post($post->ID, true);
    }
}

global $wp_rewrite;
$wp_rewrite->set_permalink_structure('/%postname%/');
flush_rewrite_rules();
WC_Cache_Helper::get_transient_version('shipping', true);
