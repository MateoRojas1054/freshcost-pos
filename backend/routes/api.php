<?php

use App\Http\Controllers\Api\AnalyticsController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BillingCycleController;
use App\Http\Controllers\Api\DailyOrderController;
use App\Http\Controllers\Api\QzController;
use App\Http\Controllers\Api\ReconciliationController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\VegetableController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    return response()->json([
        'status' => 'ok',
        'app' => config('app.name'),
    ]);
});

Route::post('/auth/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/user', fn (Request $request) => $request->user());
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    // Rutas compartidas: Administrador y Operador
    Route::middleware('role:admin,operator')->group(function () {
        Route::get('/vegetables', [VegetableController::class, 'index']);
        Route::get('/cycles/current', [BillingCycleController::class, 'current']);
        Route::get('/cycles/{cycle}/prices', [BillingCycleController::class, 'prices']);
        Route::get('/cycles/{cycle}/orders', [DailyOrderController::class, 'indexByCycle']);
        Route::post('/orders', [DailyOrderController::class, 'store']);
        Route::put('/orders/{order}', [DailyOrderController::class, 'update']);
        Route::delete('/orders/{order}', [DailyOrderController::class, 'destroy']);

        // Firma silenciosa QZ Tray (impresión térmica 3nStar RPT004)
        Route::get('/qz/certificate', [QzController::class, 'certificate']);
        Route::get('/qz/override.crt', [QzController::class, 'downloadOverrideCert']);
        Route::post('/qz/sign', [QzController::class, 'sign']);
    });

    // Rutas exclusivas Administrador
    Route::middleware('role:admin')->group(function () {
        // Catálogo de verduras
        Route::post('/vegetables', [VegetableController::class, 'store']);
        Route::put('/vegetables/{vegetable}', [VegetableController::class, 'update']);
        Route::patch('/vegetables/{vegetable}/toggle', [VegetableController::class, 'toggle']);

        // Ciclos y tarifa semanal
        Route::get('/cycles', [BillingCycleController::class, 'index']);
        Route::get('/cycles/{cycle}', [BillingCycleController::class, 'show']);
        Route::put('/cycles/{cycle}/prices', [BillingCycleController::class, 'updatePrices']);

        // Conciliación dominical y exportación
        Route::get('/cycles/{cycle}/reconciliation', [ReconciliationController::class, 'show']);
        Route::post('/cycles/{cycle}/reconcile', [ReconciliationController::class, 'reconcile']);
        Route::post('/cycles/{cycle}/reopen', [ReconciliationController::class, 'reopen']);
        Route::get('/cycles/{cycle}/export.csv', [ReconciliationController::class, 'exportCsv']);

        // Analítica estadística (4 bloques)
        Route::get('/analytics/overview', [AnalyticsController::class, 'overview']);
        Route::get('/analytics/spending', [AnalyticsController::class, 'spending']);
        Route::get('/analytics/price-history', [AnalyticsController::class, 'priceHistory']);
        Route::get('/analytics/top-vegetables', [AnalyticsController::class, 'topVegetables']);

        // Gestión de usuarios
        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::put('/users/{user}', [UserController::class, 'update']);
        Route::patch('/users/{user}/toggle', [UserController::class, 'toggle']);
    });
});
