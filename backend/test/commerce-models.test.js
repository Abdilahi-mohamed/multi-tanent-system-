import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { Conversation, CustomerAccount, Order, Product, ProductSection, ProductType, PurchaseForm, Tenant } from "../src/models.js";

test("customer accounts are unique by email and keep password hashes out of normal queries", () => {
  const customer = new CustomerAccount({
    name: "Store Customer",
    email: "CUSTOMER@example.com",
    passwordHash: "bcrypt-hash"
  });

  assert.equal(customer.validateSync(), undefined);
  assert.equal(customer.email, "customer@example.com");
  assert.equal(customer.phone, "");
  assert.equal(customer.accountStatus, "active");
  assert.equal(customer.lastLoginAt, null);
  assert.equal(CustomerAccount.schema.path("email").options.unique, true);
  assert.equal(CustomerAccount.schema.path("passwordHash").options.select, false);
  assert.equal(CustomerAccount.schema.path("googleSub").options.select, false);
  assert.equal(CustomerAccount.schema.path("role"), undefined);

  customer.accountStatus = "suspended";
  assert.equal(customer.validateSync(), undefined);
  customer.accountStatus = "super_admin";
  assert.ok(customer.validateSync().errors.accountStatus);
});

test("product types, sections, and variants validate with tenant associations", () => {
  const tenantId = new mongoose.Types.ObjectId();
  const type = new ProductType({ tenantId, name: "Clothing", displayOrder: 1 });
  const section = new ProductSection({ tenantId, typeId: type._id, name: "Shirts", displayOrder: 1 });
  const product = new Product({
    tenantId,
    sectionId: section._id,
    name: "Linen shirt",
    price: 25,
    images: ["https://example.com/shirt.jpg"],
    variants: [{
      size: "M",
      color: "Blue",
      attributes: [{ name: "Material", value: "Linen" }],
      sku: "LINEN-M-BLUE",
      stock: 3,
      price: 27
    }]
  });

  assert.equal(type.validateSync(), undefined);
  assert.equal(section.validateSync(), undefined);
  assert.equal(type.isPublished, true);
  assert.equal(section.isPublished, true);
  assert.equal(String(section.typeId), String(type._id));
  assert.equal(ProductType.schema.options.timestamps, true);
  assert.equal(product.validateSync(), undefined);
  assert.equal(product.variants[0].price, 27);
  assert.equal(product.variants[0].stock, 3);
  assert.deepEqual(product.variants[0].attributes[0].toObject(), { name: "Material", value: "Linen" });

  product.variants[0].stock = -1;
  assert.ok(product.validateSync().errors["variants.0.stock"]);
  assert.ok(ProductSection.schema.indexes().some(([fields, options]) =>
    fields.tenantId === 1 && fields.typeId === 1 && fields.name === 1 && options.unique
  ));
});

test("purchase forms are tenant-owned and orders retain a snapshot of custom answers", () => {
  const tenantId = new mongoose.Types.ObjectId();
  const form = new PurchaseForm({
    tenantId,
    draftFields: [{ key: "gift_note", label: "Gift note", type: "textarea" }],
    publishedFields: [{ key: "gift_note", label: "Gift note", type: "textarea" }],
    isPublished: true
  });
  const order = new Order({
    tenantId,
    orderNumber: "ORD-FORM-TEST",
    idempotencyKey: "test-custom-fields-key",
    customer: { name: "Store Customer", phone: "+123456789", address: "12 Main Street" },
    customFields: [{ key: "gift_note", label: "Gift note", value: "Please wrap it." }],
    item: {
      productId: new mongoose.Types.ObjectId(),
      variantId: new mongoose.Types.ObjectId(),
      name: "Gift item",
      quantity: 1,
      unitPrice: 10
    },
    subtotal: 10,
    total: 10
  });

  assert.equal(form.validateSync(), undefined);
  assert.equal(form.isPublished, true);
  assert.ok(PurchaseForm.schema.indexes().some(([fields, options]) =>
    fields.tenantId === 1 && options.unique
  ));
  assert.equal(order.validateSync(), undefined);
  assert.equal(order.customFields[0].label, "Gift note");
  assert.equal(order.customFields[0].value, "Please wrap it.");
});

test("storefront login branding is stored independently for each tenant", () => {
  const tenantA = new Tenant({
    name: "Company A",
    slug: "company-a",
    ownerName: "Owner A",
    email: "owner-a@example.com",
    loginPage: { draft: { companyName: "Company A", primaryColor: "#123456" } }
  });
  const tenantB = new Tenant({
    name: "Company B",
    slug: "company-b",
    ownerName: "Owner B",
    email: "owner-b@example.com",
    loginPage: { draft: { companyName: "Company B", primaryColor: "#654321" } }
  });

  assert.equal(tenantA.validateSync(), undefined);
  assert.equal(tenantB.validateSync(), undefined);
  assert.equal(tenantA.loginPage.draft.companyName, "Company A");
  assert.equal(tenantB.loginPage.draft.companyName, "Company B");
  assert.notEqual(tenantA.loginPage.draft.primaryColor, tenantB.loginPage.draft.primaryColor);
  assert.equal(tenantA.loginPage.isPublished, false);
});

test("orders preserve customer delivery and exact purchased variant snapshots", () => {
  const tenantId = new mongoose.Types.ObjectId();
  const productId = new mongoose.Types.ObjectId();
  const variantId = new mongoose.Types.ObjectId();
  const secondProductId = new mongoose.Types.ObjectId();
  const secondVariantId = new mongoose.Types.ObjectId();
  const customerId = new mongoose.Types.ObjectId();
  const order = new Order({
    tenantId,
    customerId,
    orderNumber: "ORD-TEST-1",
    idempotencyKey: "test-idempotency-key",
    customer: { name: "Store Customer", phone: "+123456789", email: "customer@example.com", address: "12 Main Street" },
    item: {
      productId,
      variantId,
      name: "Linen shirt",
      variant: "M / Blue",
      variantAttributes: [{ name: "Material", value: "Linen" }],
      sku: "LINEN-M-BLUE",
      size: "M",
      color: "Blue",
      sectionName: "Shirts",
      quantity: 2,
      unitPrice: 27,
      lineTotal: 54,
      imageUrl: "https://example.com/shirt-blue.jpg"
    },
    items: [
      {
        productId,
        variantId,
        name: "Linen shirt",
        variant: "M / Blue",
        variantAttributes: [{ name: "Material", value: "Linen" }],
        sku: "LINEN-M-BLUE",
        size: "M",
        color: "Blue",
        sectionName: "Shirts",
        quantity: 2,
        unitPrice: 27,
        lineTotal: 54,
        imageUrl: "https://example.com/shirt-blue.jpg"
      },
      {
        productId: secondProductId,
        variantId: secondVariantId,
        name: "Cotton socks",
        sectionName: "Accessories",
        quantity: 1,
        unitPrice: 8,
        lineTotal: 8,
        imageUrl: "https://example.com/socks.jpg"
      }
    ],
    subtotal: 62,
    deliveryFee: 4,
    total: 66,
    paymentMethod: "mobile_money",
    paymentDetails: {
      provider: "zaad",
      senderName: "Store Customer",
      senderPhone: "+123456789",
      transactionReference: "TXN-12345",
      paidAmount: 66,
      paidAt: "2026-11-14"
    }
  });

  assert.equal(order.validateSync(), undefined);
  assert.equal(order.item.imageUrl, "https://example.com/shirt-blue.jpg");
  assert.equal(order.item.sku, "LINEN-M-BLUE");
  assert.equal(order.item.variantAttributes[0].name, "Material");
  assert.equal(order.items[0].variantAttributes[0].value, "Linen");
  assert.equal(order.items.length, 2);
  assert.equal(order.total, 66);
  assert.equal(order.paymentDetails.provider, "zaad");
  assert.equal(order.paymentDetails.transactionReference, "TXN-12345");
  assert.equal(order.paymentDetails.paidAmount, 66);
  assert.equal(order.paymentDetails.paidAt.toISOString().slice(0, 10), "2026-11-14");
  assert.equal(order.paymentStatus, "pending");
  assert.equal(String(order.customerId), String(customerId));
  assert.equal(Order.schema.path("customerId").options.select, false);
});

test("order support conversations group a customer by tenant and retain order context per message", () => {
  const tenantId = new mongoose.Types.ObjectId();
  const orderId = new mongoose.Types.ObjectId();
  const secondOrderId = new mongoose.Types.ObjectId();
  const customerId = new mongoose.Types.ObjectId();
  const conversation = new Conversation({
    tenantId,
    orderId,
    orderIds: [orderId, secondOrderId],
    customerId,
    customerEmail: "CUSTOMER@example.com",
    customerName: "Store Customer",
    customerPhone: "+123456789",
    messages: [
      { sender: "customer", senderName: "Store Customer", orderId, body: "Where is my order?" },
      { sender: "customer", senderName: "Store Customer", orderId: secondOrderId, body: "I placed another order." }
    ]
  });

  assert.equal(conversation.validateSync(), undefined);
  assert.equal(conversation.customerEmail, "customer@example.com");
  assert.deepEqual(conversation.orderIds.map(String), [String(orderId), String(secondOrderId)]);
  assert.equal(conversation.unreadByMerchant, true);
  assert.equal(conversation.unreadByAdmin, true);
  assert.equal(conversation.messages[0].readByCustomerAt, null);
  assert.equal(String(conversation.messages[1].orderId), String(secondOrderId));
  assert.equal(conversation.messages[0].senderName, "Store Customer");
  assert.ok(Conversation.schema.indexes().some(([fields, options]) =>
    fields.tenantId === 1
      && fields.customerId === 1
      && options.unique
      && options.partialFilterExpression?.customerId?.$type === "objectId"
  ));
  const otherStoreConversation = new Conversation({
    tenantId: new mongoose.Types.ObjectId(),
    orderId: new mongoose.Types.ObjectId(),
    customerId,
    customerEmail: "customer@example.com",
    customerName: "Store Customer",
    customerPhone: "+123456789"
  });
  assert.equal(otherStoreConversation.validateSync(), undefined);
});
