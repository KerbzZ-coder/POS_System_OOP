import { PhysicalProduct } from "./PhysicalProduct.js";
import { ServiceProduct } from "./ServiceProduct.js";
import { ValidationError } from "../utils/errors.js";

export class ProductFactory {
    static #classes = { physical : PhysicalProduct, service : ServiceProduct}

    static fromRecord(row){
        const ProductClass = ProductFactory.#classes[row.product_type];

        if(!ProductClass) throw new ValidationError(`Invalid product type: ${row.product_type}`);
        return new ProductClass({
            id: row.id,
            sku: row.sku,
            product_name: row.product_name,
            category: row.category,
            price: Number(row.price),
            stock: Number(row.stock),
        });
    }
}