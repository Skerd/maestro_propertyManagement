import {Document, model, Schema, SchemaTypes} from 'mongoose';
import {Decimal128} from "mongodb";
import {IFloor} from "../floor/floor";
import {IUnitType} from "../unitType/unitType";
import {ICurrency} from "@coreModule/database/schemas/currency/currency";
import {IMedia} from "@coreModule/database/schemas/media/media";
import {normalizeSchemaPermissions} from "@coreModule/database/utilities";
import ownershipPlugin from "@coreModule/database/plugins/ownershipPlugin";
import publicMediaPlugin from "@coreModule/database/plugins/publicMediaPlugin";
import auditPlugin from "@coreModule/database/plugins/auditPlugin";
import softDeletePlugin from "@coreModule/database/plugins/softDeletePlugin";
import {
    ILifeCyclePluginFields,
    IOwnershipPluginFields,
    ISoftDeletePluginFields
} from "@coreModule/database/types/plugin-fields";
import {applyUnitIndexes} from "./unit.indexes";
import {ICompany} from "@coreModule/database/schemas/company/company";
import {IInspection} from "../inspection/inspection";
import {IModificationRequest} from "../modificationRequest/modificationRequest";
import {IReservation} from "../reservation/reservation";
import {ISale} from "../sale/sale";
import type {IUnitCost} from "../unitCost/unitCost";
import {COLUMN_TYPE} from "armonia/src/modules/core/database/filter/typeOperators";
import {
    PRICE_VISIBILITY_VALUES,
    type PriceVisibility,
} from "armonia/src/modules/propertyManagement/api/realEstate/private/priceVisibility.constants";
import {addModelData} from "@coreModule/database/collections";
import {unitViews} from "./unit.views";
import {validateSchemaDefAgainstMongoose} from "@coreModule/database/utilities/validateSchemaDefAgainstMongoose";
import {UnitSchemaDef, UNIT_LONG_TEXT_MAX, UNIT_NUMBER_MAX, UNIT_SHORT_TEXT_MAX} from "armonia/src/modules/propertyManagement/api/realEstate/private/unit/unit/unit.schema-def";
import {
    UNIT_CONSTRUCTION_STATUS_VALUES,
    UNIT_ORIENTATION_VALUES,
    UnitConstructionStatus,
    UnitOrientation,
    UnitStatus
} from "armonia/src/modules/propertyManagement/api/realEstate/private/unit/unit/unit.constants";
import {UnitTypeSimpleSnippet} from "../unitType/unitType.snippets";
import {CurrencySimpleSnippet} from "@coreModule/database/schemas/currency/currency.snippets";
import {MediaSimpleSnippet} from "@coreModule/database/schemas/media/media.snippets";
import {FloorSimpleSnippet} from "../floor/floor.snippets";
import {UnitSimpleSnippet} from "./unit.snippets";
import {InspectionSimpleSnippet} from "../inspection/inspection.snippets";
import {
    ModificationRequestSimpleSnippet
} from "../modificationRequest/modificationRequest.snippets";
import {ReservationBlankSnippet,} from "../reservation/reservation.snippets";
import {SaleBlankSnippet} from "../sale/sale.snippets";
import {UnitCostSimpleSnippet} from "../unitCost/unitCost.snippets";
import lifeCyclePlugin from "@coreModule/database/plugins/lifeCyclePlugin";

export interface IPriceHistoryEntry {
    price: Decimal128;
    currency: ICurrency;
    changedAt: Date;
    changedBy: import("mongodb").ObjectId;
    reason?: string;
}

export interface IUnit extends Document, IOwnershipPluginFields, ISoftDeletePluginFields, ILifeCyclePluginFields {
    unitType: IUnitType;
    unitNumber: string;
    name: string;
    area: number;
    sharedArea: number;
    netArea: number,
    verandaArea?: number,
    price: Decimal128;
    priceCurrency: ICurrency;
    hasBalcony: boolean;
    hasTerrace: boolean;
    hasSeaView: boolean;
    hasCityView: boolean;
    hasLakeView: boolean;
    hasElevator: boolean;

    numberOfRooms: number;
    numberOfBathrooms: number;
    description?: string;
    mainImage: IMedia;
    imageGallery: IMedia[];
    videoGallery: IMedia[];
    mediaFiles?: IMedia[];
    marketingBooklet?: IMedia; // single marketing booklet PDF
    polygonCoordinates?: {x: number, y: number}[]; // Relative coordinates (0-1) for unit location on floor main image

    status: UnitStatus,
    unavailableNotes?: string,
    connectedUnits: IUnit[],
    inspections: IInspection[],
    modificationRequests: IModificationRequest[],
    costs: IUnitCost[],

    // Reservation reference (when status is RESERVED)
    reservation?: IReservation,

    // Sale reference (when status is SOLD)
    sale?: ISale,

    floor: IFloor;
    edifice?: import("mongodb").ObjectId; // denormalized from floor.edifice for fast dashboard queries
    project?: import("mongodb").ObjectId; // denormalized from floor.edifice.project for fast dashboard queries
    company: ICompany;
    orientation?: UnitOrientation;
    constructionStatus?: UnitConstructionStatus;
    saleCommissionRatePercent?: number;
    reservationCommissionRatePercent?: number;
    priceHistory?: IPriceHistoryEntry[];
    /** When false, unit price follows edifice m² rates on cascade / PDF re-import. */
    priceManuallyEdited?: boolean;
    featuredOnHomepage?: boolean;
    featuredSortOrder?: number;
    /** Public price visibility for this unit; `inherit` follows floor → edifice → project. */
    priceVisibility?: PriceVisibility;
}

const UnitSchema = new Schema<IUnit>(
    {
        // Name, building and floor are declared first so the table leads with them (UX-12).
        name: {
            type: Schema.Types.String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: UNIT_SHORT_TEXT_MAX,
        },
        edifice: {
            type: Schema.Types.ObjectId,
            ref: "Edifice",
            required: false,
            permissions: {
                self: { write: "no-permission" },
                others: { write: "no-permission" },
            },
        },
        floor: {
            type: Schema.Types.ObjectId,
            ref: 'Floor',
            required: true,
            refAllowlist: FloorSimpleSnippet
        },
        unitType: {
            type: Schema.Types.ObjectId,
            ref: 'UnitType',
            required: true,
            refAllowlist: UnitTypeSimpleSnippet
        },
        unitNumber: {
            type: Schema.Types.String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: UNIT_NUMBER_MAX,
            // Usually the same text as the name.
            dynamicTableConfiguration: {visible: false},
        },
        area: {
            type: Schema.Types.Number,
            required: true
        },
        sharedArea: {
            type: Schema.Types.Number,
            required: true,
            dynamicTableConfiguration: {visible: false},
        },
        netArea: {
            type: Schema.Types.Number,
            // required: true
            dynamicTableConfiguration: {visible: false},
        },
        verandaArea: {
            type: Schema.Types.Number,
            required: false,
            min: 0,
            dynamicTableConfiguration: {visible: false},
        },
        price: {
            type: SchemaTypes.Decimal128,
            required: true,
            dynamicTableConfiguration: {currencyPath: "priceCurrency"},
            set: (v: number | string | Decimal128 | null | undefined) => {
                // Queries run the setter too: `{amount: {$ne: null}}` passes null (TD-B182).
                if (v == null || v instanceof Decimal128) return v;
                return Decimal128.fromString(v.toString());
            },
            validate: {
                validator: function(value: Decimal128) {
                    if (!value) return false;
                    const numValue = parseFloat(value.toString());
                    return numValue >= 0;
                },
                message: 'Price must be non-negative'
            }
        },
        priceCurrency: {
            type: Schema.Types.ObjectId,
            ref: 'Currency',
            required: true,
            refAllowlist: CurrencySimpleSnippet,
            // The price column shows it (UX-07, D149); the column stays available to switch on.
            dynamicTableConfiguration: {visible: false},
        },
        status: {
            type: Schema.Types.String,
            enum: Object.values(UnitStatus),
            required: true,
            default: UnitStatus.AVAILABLE,
            dynamicTableConfiguration: {
                enumTones: {
                    available_unit:     "success",
                    unavailable_unit:   "neutral",
                    reserved_unit:      "warning",
                    sold_unit:          "danger",
                    rented_unit:        "info",
                },
            },
        },
        hasBalcony: {
            type: Schema.Types.Boolean,
            required: true,
            default: false,
            dynamicTableConfiguration: {
                hideColumn: true,
            }
        },
        hasTerrace: {
            type: Schema.Types.Boolean,
            required: true,
            default: false,
            dynamicTableConfiguration: {
                hideColumn: true,
            }
        },
        hasSeaView: {
            type: Schema.Types.Boolean,
            required: true,
            default: false,
            dynamicTableConfiguration: {
                hideColumn: true,
            }
        },
        hasCityView: {
            type: Schema.Types.Boolean,
            required: true,
            default: false,
            dynamicTableConfiguration: {
                hideColumn: true,
            }
        },
        hasLakeView: {
            type: Schema.Types.Boolean,
            required: true,
            default: false,
            dynamicTableConfiguration: {
                hideColumn: true,
            }
        },
        hasElevator: {
            type: Schema.Types.Boolean,
            required: true,
            default: false,
            dynamicTableConfiguration: {
                hideColumn: true,
            }
        },
        orientation: {
            type: SchemaTypes.String,
            enum: [...UNIT_ORIENTATION_VALUES],
            required: false,
            dynamicTableConfiguration: {
                hideColumn: true,
            }
        },
        constructionStatus: {
            type: SchemaTypes.String,
            enum: [...UNIT_CONSTRUCTION_STATUS_VALUES],
            required: false,
            dynamicTableConfiguration: {
                hideColumn: true,
            }
        },
        numberOfRooms: {
            type: Schema.Types.Number,
            required: true,
            dynamicTableConfiguration: {visible: false},
        },
        numberOfBathrooms: {
            type: Schema.Types.Number,
            required: true,
            dynamicTableConfiguration: {visible: false},
        },
        description: {
            type: Schema.Types.String,
            required: false,
            default: '',
            maxlength: UNIT_LONG_TEXT_MAX,
            dynamicTableConfiguration: {visible: false},
        },
        mainImage: {
            mediaKind: "image",
            type: SchemaTypes.ObjectId,
            ref: "Media",
            dynamicTableConfiguration: {
                sortable: false,
                cellType: COLUMN_TYPE.AVATAR
            },
            refAllowlist: MediaSimpleSnippet
        },
        imageGallery: {
            mediaKind: "image",
            type: [{
                type: Schema.Types.ObjectId,
                ref: "Media"
            }],
            required: false,
            default: [],
            refAllowlist: MediaSimpleSnippet,
            dynamicTableConfiguration: {
                sortable: false,
                visible: false,
            }
        },
        videoGallery: {
            mediaKind: "video",
            type: [{
                type: Schema.Types.ObjectId,
                ref: "Media"
            }],
            required: false,
            default: [],
            refAllowlist: MediaSimpleSnippet,
            dynamicTableConfiguration: {
                sortable: false,
                visible: false,
            }
        },
        mediaFiles: {
            type: [{
                type: Schema.Types.ObjectId,
                ref: "Media"
            }],
            required: false,
            default: [],
            refAllowlist: MediaSimpleSnippet,
            dynamicTableConfiguration: {
                sortable: false,
                visible: false,
            }
        },
        marketingBooklet: {
            type: Schema.Types.ObjectId,
            ref: "Media",
            required: false,
            refAllowlist: MediaSimpleSnippet,
            dynamicTableConfiguration: {
                sortable: false,
                visible: false,
            },
        },
        polygonCoordinates: {
            type: [{
                x: {
                    type: Schema.Types.Number,
                    required: true,
                    min: 0,
                    max: 1,
                    dynamicTableConfiguration: {
                        filterable: false,
                        sortable: false,
                        hideColumn: true
                    }
                },
                y: {
                    type: Schema.Types.Number,
                    required: true,
                    min: 0,
                    max: 1,
                    dynamicTableConfiguration: {
                        filterable: false,
                        sortable: false,
                        hideColumn: true
                    }
                }
            }],
            required: false,
            default: undefined,
            validate: {
                validator: function(value: {x: number, y: number}[]) {
                    if (!value || value.length === 0) return true; // Optional field
                    return value.length >= 3; // Minimum 3 points for a polygon
                },
                message: 'Polygon coordinates must have at least 3 points'
            },
            dynamicTableConfiguration: {
                filterable: false,
                sortable: false,
                hideColumn: true,
                visible: false,
            }
        },
        unavailableNotes: {
            type: Schema.Types.String,
            required: false,
            trim: true,
            maxlength: UNIT_LONG_TEXT_MAX,
            dynamicTableConfiguration: {
                hideColumn: true,
            },
        },
        connectedUnits: {
            type: [{
                type: Schema.Types.ObjectId,
                ref: 'Unit'
            }],
            required: false,
            default: [],
            refAllowlist: UnitSimpleSnippet,
            dynamicTableConfiguration: {
                refDisplayKey: ['name'],
                hideColumn: true,
            }
        },
        inspections: {
            type: [{
                type: Schema.Types.ObjectId,
                ref: 'Inspection'
            }],
            required: false,
            default: [],
            refAllowlist: InspectionSimpleSnippet,
            dynamicTableConfiguration: {
                refDisplayKey: ['name'],
                hideColumn: true,
            }
        },
        modificationRequests: {
            type: [{
                type: Schema.Types.ObjectId,
                ref: 'ModificationRequest'
            }],
            required: false,
            default: [],
            refAllowlist: ModificationRequestSimpleSnippet,
            dynamicTableConfiguration: {
                refDisplayKey: ['name'],
                hideColumn: true
            }
        },
        costs: {
            type: [{
                type: Schema.Types.ObjectId,
                ref: 'UnitCost'
            }],
            required: false,
            default: [],
            refAllowlist: UnitCostSimpleSnippet,
            dynamicTableConfiguration: {
                refDisplayKey: ['name'],
                hideColumn: true,
            }
        },
        reservation: {
            type: SchemaTypes.ObjectId,
            ref: 'Reservation',
            required: false,
            index: true,
            unique: true,
            sparse: true, // Allows multiple nulls but only one non-null value,
            refAllowlist: ReservationBlankSnippet,
            dynamicTableConfiguration: {
                refDisplayKey: ['name']
            }
        },
        sale: {
            type: SchemaTypes.ObjectId,
            ref: 'Sale',
            required: false,
            index: true,
            unique: true,
            sparse: true, // Allows multiple nulls but only one non-null value,
            refAllowlist: SaleBlankSnippet,
            dynamicTableConfiguration: {
                refDisplayKey: ['name']
            }
        },
        saleCommissionRatePercent: {
            type: Schema.Types.Number,
            required: false,
            min: 0,
            max: 100,
            dynamicTableConfiguration: {
                cellType: COLUMN_TYPE.PERCENTAGE,
                visible: false,
            }
        },
        reservationCommissionRatePercent: {
            type: Schema.Types.Number,
            required: false,
            min: 0,
            max: 100,
            dynamicTableConfiguration: {
                cellType: COLUMN_TYPE.PERCENTAGE,
                visible: false,
            }
        },
        priceHistory: {
            type: [{
                price: {
                    type: SchemaTypes.Decimal128,
                    required: true,
                    set: (v: number | string | Decimal128 | null | undefined) => {
                        // Queries run the setter too: `{amount: {$ne: null}}` passes null (TD-B182).
                        if (v == null || v instanceof Decimal128) return v;
                        return Decimal128.fromString(v.toString());
                    },
                    dynamicTableConfiguration: {
                        hideColumn: true,
                        visible: false,
                        filterable: false,
                        sortable: false
                    }
                },
                currency: {
                    type: SchemaTypes.ObjectId,
                    ref: "Currency",
                    required: true,
                    dynamicTableConfiguration: {
                        hideColumn: true,
                        visible: false,
                        filterable: false,
                        sortable: false
                    }
                },
                changedAt: {
                    type: SchemaTypes.Date,
                    required: true,
                    dynamicTableConfiguration: {
                        hideColumn: true,
                        visible: false,
                        filterable: false,
                        sortable: false
                    }
                },
                changedBy: {
                    type: SchemaTypes.ObjectId,
                    ref: "User",
                    required: true,
                    dynamicTableConfiguration: {
                        hideColumn: true,
                        visible: false,
                        filterable: false,
                        sortable: false
                    }
                },
                reason: {
                    type: SchemaTypes.String,
                    required: false,
                    trim: true,
                    dynamicTableConfiguration: {
                        hideColumn: true,
                        visible: false,
                        filterable: false,
                        sortable: false
                    }
                },
            }],
            required: false,
            default: [],
            permissions: {
                self: {write: "no-permission"},
                others: {write: "no-permission"},
            },
            dynamicTableConfiguration: {
                hideColumn: true,
                visible: false,
                filterable: false,
                sortable: false
            }
        },
        priceManuallyEdited: {
            type: SchemaTypes.Boolean,
            required: false,
            default: false,
            permissions: {
                self: {write: "no-permission"},
                others: {write: "no-permission"},
            },
            dynamicTableConfiguration: {
                hideColumn: true,
                visible: false,
                filterable: false,
                sortable: false,
            },
        },
        project: {
            type: Schema.Types.ObjectId,
            ref: "Project",
            required: false,
            permissions: {
                self: { write: "no-permission" },
                others: { write: "no-permission" },
            },
        },
        featuredOnHomepage: {
            type: SchemaTypes.Boolean,
            required: false,
            default: false,
            dynamicTableConfiguration: {
                cellType: COLUMN_TYPE.BOOLEAN,
                visible: false,
            },
        },
        featuredSortOrder: {
            type: SchemaTypes.Number,
            required: false,
            default: 0,
            min: 0,
            dynamicTableConfiguration: {
                cellType: COLUMN_TYPE.NUMBER,
                visible: false,
            },
        },
        priceVisibility: {
            type: SchemaTypes.String,
            enum: [...PRICE_VISIBILITY_VALUES],
            required: false,
            default: "inherit",
            dynamicTableConfiguration: {
                filterable: true,
                sortable: true,
                cellType: COLUMN_TYPE.ENUM,
                visible: false,
            },
        },
    },
    {
        accessMode: "loose",
    }
);

// Pre-save middleware to handle status transitions and validation
UnitSchema.pre('save', function(next) {
    const unit = this as unknown as IUnit;

    if (unit.isModified('status')) {
        // Validate reservation reference when status is RESERVED
        if (unit.status === UnitStatus.RESERVED) {
            if (!unit.reservation) {
                return next(new Error('Reservation reference is required when status is RESERVED'));
            }
        }

        // Validate sale reference when status is SOLD
        if (unit.status === UnitStatus.SOLD) {
            if (!unit.sale) {
                return next(new Error('Sale reference is required when status is SOLD'));
            }
        }

        // Clear reservation/sale references when status changes away from RESERVED/SOLD
        if (unit.status === UnitStatus.AVAILABLE || unit.status === UnitStatus.UNAVAILABLE) {
            if (unit.reservation) {
                unit.reservation = undefined;
            }
            if (unit.sale) {
                unit.sale = undefined;
            }
        }

        if (unit.status !== UnitStatus.UNAVAILABLE) {
            unit.unavailableNotes = undefined;
        }

        // Clear sale reference when status changes to RESERVED
        if (unit.status === UnitStatus.RESERVED) {
            if (unit.sale) {
                unit.sale = undefined;
            }
        }

    }

    next();
});

ownershipPlugin(UnitSchema);
publicMediaPlugin(UnitSchema, {schemaDef: UnitSchemaDef});
auditPlugin(UnitSchema);
softDeletePlugin(UnitSchema);
lifeCyclePlugin(UnitSchema);
applyUnitIndexes(UnitSchema);
// Define getter for price field after schema creation (fixes TypeScript compatibility)
UnitSchema.path('price').get(function(v: Decimal128) {
    return v ? parseFloat(v.toString()) : null;
});

const Unit = model<IUnit>('Unit', UnitSchema);
normalizeSchemaPermissions(Unit);
export default Unit;
export {UnitStatus, UnitConstructionStatus, UnitOrientation, UNIT_CONSTRUCTION_STATUS_VALUES, UNIT_ORIENTATION_VALUES};

addModelData(Unit, unitViews);
// status is required in Mongoose but system-managed (set via pre-save hook) — not a form field
validateSchemaDefAgainstMongoose(UnitSchema, UnitSchemaDef, "Unit", ["status", "unavailableNotes", "priceHistory", "priceManuallyEdited", "edifice", "project"]);