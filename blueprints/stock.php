<?php
/**
 * 依 shops/*.json 佈置一間店：店名、地址、商品。
 * 台南店在打包時執行；其他店由首頁在開店時執行。會跟著商店包放在 mu-plugins/tw-shop/（子資料夾不會自動載入）。
 */
function tw_stock_shop(string $json, string $images): int
{
    $shop = json_decode(file_get_contents($json), true, 512, JSON_THROW_ON_ERROR);
    foreach (['blogname' => 'name', 'blogdescription' => 'tagline', 'woocommerce_store_address' => 'address', 'woocommerce_store_city' => 'city', 'woocommerce_store_postcode' => 'postcode'] as $option => $key) {
        update_option($option, $shop[$key]);
    }
    $count = 0;
    foreach ($shop['catalog'] as $category => $products) {
        $term = term_exists($category, 'product_cat') ?: wp_insert_term($category, 'product_cat');
        if (is_wp_error($term)) {
            throw new RuntimeException($term->get_error_message());
        }
        foreach ($products as ['name' => $name, 'sku' => $sku, 'price' => $price, 'desc' => $desc, 'weight' => $weight]) {
            $p = new WC_Product_Simple();
            $p->set_name($name);
            $p->set_sku($sku);
            $p->set_regular_price((string) $price);
            $p->set_short_description($desc . '（示範商品，非真實販售）');
            $p->set_category_ids([(int) $term['term_id']]);
            $p->set_manage_stock(true);
            $p->set_stock_quantity(50);
            $p->set_weight($weight);
            // 直接登錄原圖，不產生多種縮圖，減少檔案數與開店時間
            $file = wp_upload_bits("$sku.webp", null, file_get_contents("$images/$sku.webp"));
            if ($file['error']) {
                throw new RuntimeException("$sku 圖片：" . $file['error']);
            }
            $id = wp_insert_attachment(['post_mime_type' => 'image/webp', 'post_title' => $name, 'post_status' => 'inherit'], $file['file'], 0, true);
            if (is_wp_error($id)) {
                throw new RuntimeException($id->get_error_message());
            }
            wp_update_attachment_metadata($id, ['width' => 600, 'height' => 600, 'file' => _wp_relative_upload_path($file['file']), 'sizes' => []]);
            update_post_meta($id, '_wp_attachment_image_alt', $name . '插畫');
            $p->set_image_id($id);
            $p->save();
            $count++;
        }
    }
    return $count;
}
