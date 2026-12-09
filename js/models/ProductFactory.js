import { PhysicalProduct } from "./PhysicalProduct";
import { ServiceProduct } from "./ServiceProduct";
import { ValidationError } from "../utils/errors";

export class ProductFactory {
    static #classes = { physical : PhysicalProduct, servive : ServiceProduct}

    static fromRow(row){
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